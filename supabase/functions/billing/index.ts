import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import {
  authenticateAccessToken,
  BillingError,
  handleBillingRequest,
  loadBillingConfig,
} from "./billing.ts";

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

function runtimeEnv() {
  return {
    supabaseUrl: readEnv("SUPABASE_URL"),
    anonKey: readEnv("SUPABASE_ANON_KEY"),
    serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
    stripeSecretKey: readEnv("STRIPE_SECRET_KEY"),
    pricePro: readEnv("STRIPE_PRICE_PRO"),
    priceAgency: readEnv("STRIPE_PRICE_AGENCY"),
  };
}

let stripeClient: Stripe | null = null;
function stripe(): Stripe {
  // loadConfig has already refused a missing or live key before this runs.
  stripeClient ??= new Stripe(readEnv("STRIPE_SECRET_KEY"), { maxNetworkRetries: 1 });
  return stripeClient;
}

function serviceClient() {
  return createClient(readEnv("SUPABASE_URL"), readEnv("SUPABASE_SERVICE_ROLE_KEY"), authOptions);
}

// The service role and Stripe keys are used only here, inside the function.
Deno.serve((req: Request) =>
  handleBillingRequest(req, {
    loadConfig: () => loadBillingConfig(runtimeEnv()),
    authenticate: (token) =>
      authenticateAccessToken(token, {
        supabaseUrl: readEnv("SUPABASE_URL"),
        anonKey: readEnv("SUPABASE_ANON_KEY"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
        createAuthClient: (url, key) => {
          const client = createClient(url, key, authOptions);
          return {
            auth: {
              getUser: (jwt: string) => client.auth.getUser(jwt),
            },
          };
        },
      }),
    store: {
      findCustomer: async (userId) => {
        const { data, error } = await serviceClient()
          .from("billing_customers")
          .select("stripe_customer_id")
          .eq("user_id", userId)
          .maybeSingle();
        if (error) throw new BillingError();
        return data ? String(data.stripe_customer_id) : null;
      },
      saveCustomer: async (userId, customerId) => {
        const client = serviceClient();
        const { error } = await client
          .from("billing_customers")
          .upsert(
            { user_id: userId, stripe_customer_id: customerId },
            { onConflict: "user_id", ignoreDuplicates: true },
          );
        if (error) throw new BillingError();
        // A parallel request may have stored first; the stored row wins.
        const { data, error: readError } = await client
          .from("billing_customers")
          .select("stripe_customer_id")
          .eq("user_id", userId)
          .single();
        if (readError || !data) throw new BillingError();
        return String(data.stripe_customer_id);
      },
    },
    stripe: {
      createCustomer: async (userId, idempotencyKey) => {
        // No email or name: Checkout collects what Stripe needs on its own page.
        const customer = await stripe().customers.create(
          { metadata: { supabase_user_id: userId } },
          { idempotencyKey },
        );
        return customer.id;
      },
      listSubscriptionStatuses: async (customerId) => {
        const list = await stripe().subscriptions.list({
          customer: customerId,
          status: "all",
          limit: 100,
        });
        return list.data.map((subscription) => subscription.status);
      },
      createCheckoutSession: async (params) => {
        const session = await stripe().checkout.sessions.create({
          mode: "subscription",
          customer: params.customerId,
          line_items: [{ price: params.priceId, quantity: 1 }],
          client_reference_id: params.userId,
          subscription_data: { metadata: { supabase_user_id: params.userId } },
          success_url: params.successUrl,
          cancel_url: params.cancelUrl,
        });
        return session.url;
      },
      createPortalSession: async (customerId, returnUrl) => {
        const session = await stripe().billingPortal.sessions.create({
          customer: customerId,
          return_url: returnUrl,
        });
        return session.url;
      },
    },
  })
);
