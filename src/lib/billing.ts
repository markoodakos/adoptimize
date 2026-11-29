import { supabase } from "@/integrations/supabase/client";

// Stripe test-mode billing. The browser sends only an action and a plan key; the
// billing edge function maps the plan to a price and builds every URL itself.

export type PaidPlan = "pro" | "agency";
export type BillingRequest = { action: "checkout"; plan: PaidPlan } | { action: "portal" };
export type BillingFailure = "unauthorized" | "already_subscribed" | "no_billing_account" | "failed";
// Optional never-fields let callers read url/reason without union narrowing.
export type BillingResult =
  | { ok: true; url: string; reason?: never }
  | { ok: false; url?: never; reason: BillingFailure };

export const TEST_MODE_LABEL =
  "Test mode, no real charges. Use card 4242 4242 4242 4242, any future date, any CVC. Don't enter real card details.";
export const DEMO_PLANS_NOTE =
  "Plans don't change anything in this demo; every account gets 5 AI analyses a day.";
export const ANNUAL_UNAVAILABLE =
  "Annual billing isn't available in test mode — switch to Monthly";

export const CHECKOUT_URL_PREFIX = "https://checkout.stripe.com/";
export const PORTAL_URL_PREFIX = "https://billing.stripe.com/";

function failureStatus(error: unknown): number {
  if (typeof error !== "object" || error === null || !("context" in error)) return 0;
  return error.context instanceof Response ? error.context.status : 0;
}

async function failureCode(error: unknown): Promise<string | null> {
  if (typeof error !== "object" || error === null || !("context" in error)) return null;
  const context = error.context;
  if (!(context instanceof Response)) return null;
  try {
    const body: unknown = await context.clone().json();
    if (typeof body === "object" && body !== null && typeof (body as { error?: unknown }).error === "string") {
      return (body as { error: string }).error;
    }
  } catch {
    // Not JSON: fall through to the generic failure.
  }
  return null;
}

export async function requestBilling(request: BillingRequest): Promise<BillingResult> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) return { ok: false, reason: "unauthorized" };

    const { data, error } = await supabase.functions.invoke("billing", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: request,
    });
    if (error) {
      const status = failureStatus(error);
      if (status === 401) return { ok: false, reason: "unauthorized" };
      if (status === 409) {
        const code = await failureCode(error);
        if (code === "already_subscribed" || code === "no_billing_account") {
          return { ok: false, reason: code };
        }
      }
      return { ok: false, reason: "failed" };
    }

    const url = typeof data === "object" && data !== null ? (data as { url?: unknown }).url : undefined;
    const prefix = request.action === "checkout" ? CHECKOUT_URL_PREFIX : PORTAL_URL_PREFIX;
    if (typeof url !== "string" || !url.startsWith(prefix)) return { ok: false, reason: "failed" };
    return { ok: true, url };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

// Full-page redirect to Stripe's hosted page. Kept separate so tests can replace it.
export function goToStripe(url: string): void {
  window.location.assign(url);
}

// --- Settings → Billing ---

export interface BillingSubscription {
  stripe_subscription_id: string;
  plan: string | null;
  status: string;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
  current_period_end: string | null;
  updated_at: string;
}

export const BILLING_SUBSCRIPTION_COLUMNS =
  "stripe_subscription_id, plan, status, cancel_at_period_end, cancel_at, current_period_end, updated_at";

// Subscriptions that still count as the user's plan. Ended ones (canceled,
// incomplete_expired) mean the user is back on Starter.
const CURRENT_STATUSES = ["active", "trialing", "past_due", "unpaid", "paused", "incomplete"];

export function pickCurrentSubscription(
  rows: readonly BillingSubscription[] | null | undefined,
): BillingSubscription | null {
  const current = (rows ?? []).filter((row) => CURRENT_STATUSES.includes(row.status));
  if (current.length === 0) return null;
  return [...current].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function planLabel(subscription: BillingSubscription | null): string {
  if (!subscription) return "Starter (free)";
  if (subscription.plan === "pro") return "Pro (test)";
  if (subscription.plan === "agency") return "Agency (test)";
  return "Unknown plan (test)";
}

export function statusLine(subscription: BillingSubscription | null): string {
  if (!subscription) return "No paid plan. Paid plans are available in Stripe test mode.";
  const periodEnd = formatDate(subscription.current_period_end);
  const cancelDate = formatDate(subscription.cancel_at) ?? periodEnd;
  switch (subscription.status) {
    case "active":
    case "trialing":
      if (subscription.cancel_at_period_end || subscription.cancel_at) {
        return cancelDate ? `Cancels on ${cancelDate}` : "Cancels at the end of the period";
      }
      if (subscription.status === "trialing") return periodEnd ? `Trial · renews on ${periodEnd}` : "Trial";
      return periodEnd ? `Active · renews on ${periodEnd}` : "Active";
    case "past_due":
    case "unpaid":
      return "Payment past due";
    case "incomplete":
      return "Payment pending";
    case "paused":
      return "Paused";
    default:
      return subscription.status;
  }
}
