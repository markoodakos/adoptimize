import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import {
  handleWebhookRequest,
  loadWebhookConfig,
  type SubscriptionSnapshot,
} from "./webhook.ts";
import { verifyStripeEvent } from "./verify.ts";

function readEnv(name: string): string {
  const value = Deno.env.get(name);
  return typeof value === "string" ? value.trim() : "";
}

const authOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

let stripeClient: Stripe | null = null;
function stripe(): Stripe {
  // loadConfig has already refused a missing or live key before this runs.
  stripeClient ??= new Stripe(readEnv("STRIPE_SECRET_KEY"), { maxNetworkRetries: 1 });
  return stripeClient;
}

function serviceClient() {
  return createClient(readEnv("SUPABASE_URL"), readEnv("SUPABASE_SERVICE_ROLE_KEY"), authOptions);
}

function isMissingResource(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const e = error as { statusCode?: unknown; code?: unknown };
  return e.statusCode === 404 || e.code === "resource_missing";
}

function idOf(value: string | { id: string } | null | undefined): string {
  if (typeof value === "string") return value;
  return value?.id ?? "";
}

// The Stripe and service role keys are used only here, inside the function.
Deno.serve((req: Request) =>
  handleWebhookRequest(req, {
    now: () => new Date(),
    loadConfig: () =>
      loadWebhookConfig({
        supabaseUrl: readEnv("SUPABASE_URL"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
        stripeSecretKey: readEnv("STRIPE_SECRET_KEY"),
        webhookSecret: readEnv("STRIPE_WEBHOOK_SECRET"),
        pricePro: readEnv("STRIPE_PRICE_PRO"),
        priceAgency: readEnv("STRIPE_PRICE_AGENCY"),
      }),
    verify: (rawBody, signature, secret) => verifyStripeEvent(stripe(), rawBody, signature, secret),
    retrieveSubscription: async (id): Promise<SubscriptionSnapshot | null> => {
      let subscription: Stripe.Subscription;
      try {
        subscription = await stripe().subscriptions.retrieve(id);
      } catch (error) {
        if (isMissingResource(error)) return null;
        throw error;
      }
      // Since API 2025-03-31.basil the billing period lives on the subscription item.
      const item = subscription.items.data[0];
      return {
        id: subscription.id,
        customerId: idOf(subscription.customer),
        status: subscription.status,
        priceId: item?.price?.id ?? null,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        cancelAt: subscription.cancel_at ?? null,
        currentPeriodEnd: item?.current_period_end ?? null,
      };
    },
    findUserByCustomer: async (customerId) => {
      const { data, error } = await serviceClient()
        .from("billing_customers")
        .select("user_id")
        .eq("stripe_customer_id", customerId)
        .maybeSingle();
      if (error) throw new Error("lookup_failed");
      return data ? String(data.user_id) : null;
    },
    upsertSubscription: async (row) => {
      const { error } = await serviceClient()
        .from("billing_subscriptions")
        .upsert(row, { onConflict: "stripe_subscription_id" });
      if (!error) return "ok";
      if (error.code === "23503") return "user_missing";
      throw new Error("upsert_failed");
    },
    forgetCustomer: async (customerId) => {
      const client = serviceClient();
      const subs = await client
        .from("billing_subscriptions")
        .delete()
        .eq("stripe_customer_id", customerId);
      if (subs.error) throw new Error("delete_failed");
      const customers = await client
        .from("billing_customers")
        .delete()
        .eq("stripe_customer_id", customerId);
      if (customers.error) throw new Error("delete_failed");
    },
  })
);
