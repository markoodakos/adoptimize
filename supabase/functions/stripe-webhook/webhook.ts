// Stripe test-mode webhook. verify_jwt is off because Stripe sends no Supabase JWT;
// every request must instead carry a valid Stripe-Signature over the raw body.
// Events are only triggers: the subscription is re-read from Stripe and upserted, so
// duplicate and out-of-order deliveries cannot write stale data.

export const MAX_BODY_BYTES = 256 * 1024;

export type Plan = "pro" | "agency";

export const SUBSCRIPTION_STATUSES: readonly string[] = [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
];

export const HANDLED_EVENTS: readonly string[] = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.deleted",
];

// The few event fields this function reads, after the signature has been verified.
export interface VerifiedEvent {
  type: string;
  livemode: boolean;
  data: { object: Record<string, unknown> };
}

export interface SubscriptionSnapshot {
  id: string;
  customerId: string;
  status: string;
  priceId: string | null;
  cancelAtPeriodEnd: boolean;
  cancelAt: number | null;
  currentPeriodEnd: number | null;
}

export interface SubscriptionRow {
  stripe_subscription_id: string;
  user_id: string;
  stripe_customer_id: string;
  plan: Plan | null;
  price_id: string | null;
  status: string;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
  current_period_end: string | null;
  updated_at: string;
}

export interface WebhookConfig {
  webhookSecret: string;
  planByPrice: Record<string, Plan>;
}

export interface WebhookRuntimeEnv {
  supabaseUrl: string;
  serviceRoleKey: string;
  stripeSecretKey: string;
  webhookSecret: string;
  pricePro: string;
  priceAgency: string;
}

export interface WebhookDeps {
  // Throws ConfigError when a secret is missing or not a test-mode value.
  loadConfig(): WebhookConfig;
  // Throws on a missing, malformed, stale or wrong signature.
  verify(rawBody: string, signature: string, secret: string): Promise<VerifiedEvent>;
  // Current state from Stripe, or null when Stripe has no such subscription.
  retrieveSubscription(id: string): Promise<SubscriptionSnapshot | null>;
  findUserByCustomer(customerId: string): Promise<string | null>;
  // "user_missing" when the user was deleted in the meantime (foreign key violation).
  upsertSubscription(row: SubscriptionRow): Promise<"ok" | "user_missing">;
  // Removes the customer mapping and its subscription rows.
  forgetCustomer(customerId: string): Promise<void>;
  now(): Date;
}

export class ConfigError extends Error {
  constructor() {
    super("configuration_unavailable");
    this.name = "ConfigError";
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUBSCRIPTION_ID_PATTERN = /^sub_[A-Za-z0-9]+$/;
const CUSTOMER_ID_PATTERN = /^cus_[A-Za-z0-9]+$/;

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isTestSecretKey(key: string): boolean {
  return /^(sk|rk)_test_[A-Za-z0-9]+$/.test(key);
}

export function loadWebhookConfig(env: WebhookRuntimeEnv): WebhookConfig {
  if (!env.supabaseUrl.trim() || !env.serviceRoleKey.trim()) throw new ConfigError();
  if (!isTestSecretKey(env.stripeSecretKey.trim())) throw new ConfigError();
  const webhookSecret = env.webhookSecret.trim();
  if (!/^whsec_[A-Za-z0-9+/=]+$/.test(webhookSecret)) throw new ConfigError();
  const pro = env.pricePro.trim();
  const agency = env.priceAgency.trim();
  if (!/^price_[A-Za-z0-9]+$/.test(pro) || !/^price_[A-Za-z0-9]+$/.test(agency)) {
    throw new ConfigError();
  }
  if (pro === agency) throw new ConfigError();
  return { webhookSecret, planByPrice: { [pro]: "pro", [agency]: "agency" } };
}

function idOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (isRecord(value) && typeof value.id === "string") return value.id;
  return null;
}

// The subscription a handled event points at, or null when it points at none.
export function subscriptionIdFromEvent(event: VerifiedEvent): string | null {
  const object = event.data.object;
  if (event.type === "checkout.session.completed") {
    if (object.mode !== "subscription") return null;
    return idOf(object.subscription);
  }
  if (event.type.startsWith("customer.subscription.")) return idOf(object.id);
  return null;
}

function toIso(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000).toISOString();
}

export function toSubscriptionRow(
  subscription: SubscriptionSnapshot,
  userId: string,
  planByPrice: Record<string, Plan>,
  now: Date,
): SubscriptionRow {
  const plan = subscription.priceId !== null && Object.hasOwn(planByPrice, subscription.priceId)
    ? planByPrice[subscription.priceId]
    : null;
  return {
    stripe_subscription_id: subscription.id,
    user_id: userId,
    stripe_customer_id: subscription.customerId,
    plan,
    price_id: subscription.priceId,
    status: subscription.status,
    cancel_at_period_end: subscription.cancelAtPeriodEnd,
    cancel_at: toIso(subscription.cancelAt),
    current_period_end: toIso(subscription.currentPeriodEnd),
    updated_at: now.toISOString(),
  };
}

type Outcome = { status: number; body: Record<string, unknown> };
const received = (note?: string): Outcome => ({
  status: 200,
  body: note ? { received: true, ignored: note } : { received: true },
});

async function syncSubscription(
  subscriptionId: string,
  config: WebhookConfig,
  deps: WebhookDeps,
): Promise<Outcome> {
  if (!SUBSCRIPTION_ID_PATTERN.test(subscriptionId)) return received("not_a_subscription");
  const subscription = await deps.retrieveSubscription(subscriptionId);
  // Unknown to Stripe (for example a Dashboard test event with sample ids).
  if (subscription === null) return received("subscription_not_found");
  if (
    subscription.id !== subscriptionId ||
    !CUSTOMER_ID_PATTERN.test(subscription.customerId) ||
    !SUBSCRIPTION_STATUSES.includes(subscription.status)
  ) {
    return received("unexpected_subscription");
  }
  // Only customers this app created are mapped to users; nothing else is trusted.
  const userId = await deps.findUserByCustomer(subscription.customerId);
  if (userId === null || !UUID_PATTERN.test(userId)) return received("unknown_customer");
  const row = toSubscriptionRow(subscription, userId, config.planByPrice, deps.now());
  const result = await deps.upsertSubscription(row);
  if (result === "user_missing") return received("user_missing");
  return received();
}

async function handleEvent(
  event: VerifiedEvent,
  config: WebhookConfig,
  deps: WebhookDeps,
): Promise<Outcome> {
  if (event.livemode !== false) return received("livemode");
  if (!HANDLED_EVENTS.includes(event.type)) return received("event_type");

  if (event.type === "customer.deleted") {
    const customerId = idOf(event.data.object.id);
    if (customerId === null || !CUSTOMER_ID_PATTERN.test(customerId)) {
      return received("not_a_customer");
    }
    await deps.forgetCustomer(customerId);
    return received();
  }

  const subscriptionId = subscriptionIdFromEvent(event);
  if (subscriptionId === null) return received("no_subscription");
  return await syncSubscription(subscriptionId, config, deps);
}

export async function handleWebhookRequest(
  req: Request,
  deps: WebhookDeps,
): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "method_not_allowed" }, { Allow: "POST" });
  }

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: "payload_too_large" });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature || signature.length > 2048) {
    return jsonResponse(400, { error: "invalid_signature" });
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return jsonResponse(400, { error: "invalid_body" });
  }
  if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: "payload_too_large" });
  }

  let config: WebhookConfig;
  try {
    config = deps.loadConfig();
  } catch {
    // 500 so Stripe retries once the secrets are in place.
    return jsonResponse(500, { error: "webhook_unavailable" });
  }

  let event: VerifiedEvent;
  try {
    event = await deps.verify(rawBody, signature, config.webhookSecret);
  } catch {
    return jsonResponse(400, { error: "invalid_signature" });
  }
  if (!isRecord(event) || typeof event.type !== "string" || !isRecord(event.data) || !isRecord(event.data.object)) {
    return jsonResponse(400, { error: "invalid_event" });
  }

  try {
    const outcome = await handleEvent(event, config, deps);
    return jsonResponse(outcome.status, outcome.body);
  } catch {
    // Stripe or database failure: no details out; Stripe retries the delivery.
    return jsonResponse(500, { error: "webhook_failed" });
  }
}
