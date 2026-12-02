// Stripe test-mode billing: start a hosted Checkout for a plan, or open the Customer
// Portal. The client sends only {action, plan}; price IDs come from secrets, return URLs
// from a fixed origin list, and the user id from the verified access token. Plans
// unlock nothing in this demo. Auth and CORS helpers are copied from delete-account on
// purpose, so the live functions stay untouched.

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const MAX_BEARER_CHARS = 8192;
export const MAX_BODY_BYTES = 1024;

// Return URLs are built only from these. The request's Origin header can pick one of
// them; anything else (including a missing header) falls back to production.
export const PRODUCTION_ORIGIN = "https://adoptimize.odako.dev";
// The old Vercel address stays allowed while the move settles (it redirects to
// production once the switch is done); remove it the next time this function is
// deployed for another reason.
export const LEGACY_ORIGIN = "https://adoptimize-030ba79e.vercel.app";
export const ALLOWED_ORIGINS: readonly string[] = [
  "http://localhost:8080",
  PRODUCTION_ORIGIN,
  LEGACY_ORIGIN,
];

export const CHECKOUT_URL_PREFIX = "https://checkout.stripe.com/";
export const PORTAL_URL_PREFIX = "https://billing.stripe.com/";

export type Plan = "pro" | "agency";

// A customer with a subscription in one of these states must manage it in the portal
// instead of starting a second Checkout.
export const OPEN_SUBSCRIPTION_STATUSES: readonly string[] = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "paused",
  "incomplete",
];

export type BillingRequest = { action: "checkout"; plan: Plan } | { action: "portal" };

export type AuthResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "unauthorized" | "unavailable" };

export interface BillingConfig {
  prices: Record<Plan, string>;
}

export interface BillingRuntimeEnv {
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  stripeSecretKey: string;
  pricePro: string;
  priceAgency: string;
}

export interface CheckoutParams {
  customerId: string;
  priceId: string;
  userId: string;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSessionCreateParams {
  mode: "subscription";
  customer: string;
  line_items: { price: string; quantity: number }[];
  client_reference_id: string;
  subscription_data: { metadata: { supabase_user_id: string } };
  success_url: string;
  cancel_url: string;
  adaptive_pricing: { enabled: false };
}

// Body of stripe.checkout.sessions.create. Adaptive Pricing is off per session, so
// Checkout always charges the USD amounts /pricing shows, whatever the account default
// (it would otherwise convert to the visitor's local currency and add a fee).
export function checkoutSessionParams(params: CheckoutParams): CheckoutSessionCreateParams {
  return {
    mode: "subscription",
    customer: params.customerId,
    line_items: [{ price: params.priceId, quantity: 1 }],
    client_reference_id: params.userId,
    subscription_data: { metadata: { supabase_user_id: params.userId } },
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    adaptive_pricing: { enabled: false },
  };
}

export interface BillingStore {
  // The stored Stripe customer id for this user, or null.
  findCustomer(userId: string): Promise<string | null>;
  // Saves the mapping; if a row already exists, returns the stored id instead.
  saveCustomer(userId: string, customerId: string): Promise<string>;
}

export interface StripeGateway {
  createCustomer(userId: string, idempotencyKey: string): Promise<string>;
  listSubscriptionStatuses(customerId: string): Promise<string[]>;
  createCheckoutSession(params: CheckoutParams): Promise<string | null>;
  createPortalSession(customerId: string, returnUrl: string): Promise<string | null>;
}

export interface BillingDeps {
  authenticate(token: string): Promise<AuthResult>;
  // Throws ConfigError when a secret is missing or not a test-mode value.
  loadConfig(): BillingConfig;
  store: BillingStore;
  stripe: StripeGateway;
}

interface AuthUser {
  id: string;
  is_anonymous?: boolean;
  role?: string;
  app_metadata?: { provider?: string };
}

export interface AuthClient {
  auth: {
    getUser(jwt: string): Promise<{
      data: { user: AuthUser | null };
      error: unknown;
    }>;
  };
}

export interface AuthenticateEnv {
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  createAuthClient: (url: string, key: string) => AuthClient;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CUSTOMER_ID_PATTERN = /^cus_[A-Za-z0-9]+$/;

export class ConfigError extends Error {
  constructor() {
    super("configuration_unavailable");
    this.name = "ConfigError";
  }
}

export class BillingError extends Error {
  constructor() {
    super("billing_failed");
    this.name = "BillingError";
  }
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sameSecret(left: string, right: string): boolean {
  if (!left || !right) return false;
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let mismatch = a.length === b.length ? 0 : 1;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    mismatch |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return mismatch === 0;
}

export function readBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1];
  if (token.length < 1 || token.length > MAX_BEARER_CHARS) return null;
  return token;
}

// Test mode only: a live key is a configuration error, never a fallback.
export function isTestSecretKey(key: string): boolean {
  return /^(sk|rk)_test_[A-Za-z0-9]+$/.test(key);
}

export function loadBillingConfig(env: BillingRuntimeEnv): BillingConfig {
  const required = [env.supabaseUrl, env.anonKey, env.serviceRoleKey];
  if (required.some((value) => value.trim().length === 0)) throw new ConfigError();
  if (!isTestSecretKey(env.stripeSecretKey.trim())) throw new ConfigError();
  const pro = env.pricePro.trim();
  const agency = env.priceAgency.trim();
  if (!/^price_[A-Za-z0-9]+$/.test(pro) || !/^price_[A-Za-z0-9]+$/.test(agency)) {
    throw new ConfigError();
  }
  if (pro === agency) throw new ConfigError();
  return { prices: { pro, agency } };
}

// Strict: exactly the expected keys, so a client-sent price, amount or URL is rejected
// rather than silently ignored.
export function parseBillingRequest(value: unknown): BillingRequest | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value).sort();
  if (value.action === "checkout") {
    if (keys.length !== 2 || keys[0] !== "action" || keys[1] !== "plan") return null;
    if (value.plan !== "pro" && value.plan !== "agency") return null;
    return { action: "checkout", plan: value.plan };
  }
  if (value.action === "portal") {
    if (keys.length !== 1) return null;
    return { action: "portal" };
  }
  return null;
}

export function pickOrigin(requestOrigin: string | null): string {
  if (requestOrigin && ALLOWED_ORIGINS.includes(requestOrigin)) return requestOrigin;
  return PRODUCTION_ORIGIN;
}

export function returnUrls(origin: string) {
  return {
    success: `${origin}/settings?billing=success`,
    cancel: `${origin}/pricing?billing=cancelled`,
    portalReturn: `${origin}/settings`,
  };
}

export function customerIdempotencyKey(userId: string): string {
  return `adoptimize-customer-${userId}`;
}

function classifyAuthFailure(error: unknown): "unauthorized" | "unavailable" {
  if (!isRecord(error)) return "unavailable";
  const name = typeof error.name === "string" ? error.name : "";
  const status = typeof error.status === "number" && Number.isFinite(error.status)
    ? error.status
    : undefined;

  if (
    name === "AuthRetryableFetchError" ||
    name === "AuthUnknownError" ||
    status === 0 ||
    (status !== undefined && status >= 500)
  ) {
    return "unavailable";
  }

  if (
    name === "AuthApiError" ||
    name === "AuthSessionMissingError" ||
    name === "AuthInvalidJwtError" ||
    name === "AuthInvalidCredentialsError" ||
    (status !== undefined && status >= 400 && status < 500)
  ) {
    return "unauthorized";
  }

  return "unavailable";
}

export async function authenticateAccessToken(
  token: string,
  env: AuthenticateEnv,
): Promise<AuthResult> {
  const supabaseUrl = env.supabaseUrl.trim();
  const anonKey = env.anonKey.trim();
  const serviceRoleKey = env.serviceRoleKey.trim();
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return { ok: false, reason: "unavailable" };
  }
  if (sameSecret(token, anonKey) || sameSecret(token, serviceRoleKey)) {
    return { ok: false, reason: "unauthorized" };
  }

  try {
    const client = env.createAuthClient(supabaseUrl, anonKey);
    const { data, error } = await client.auth.getUser(token);
    if (error) return { ok: false, reason: classifyAuthFailure(error) };
    if (!data.user) return { ok: false, reason: "unauthorized" };
    const user = data.user;
    if (user.is_anonymous === true || user.role === "anon") {
      return { ok: false, reason: "unauthorized" };
    }
    if (user.app_metadata?.provider === "anonymous") {
      return { ok: false, reason: "unauthorized" };
    }
    if (!UUID_PATTERN.test(user.id)) return { ok: false, reason: "unauthorized" };
    return { ok: true, userId: user.id };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

async function readJsonBody(req: Request): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return undefined;
  let text: string;
  try {
    text = await req.text();
  } catch {
    return undefined;
  }
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// Reuses the stored customer, or creates one and stores it before any Checkout session
// exists. If storing fails, BillingError: no session is created for an unsaved customer.
async function ensureCustomer(userId: string, deps: BillingDeps): Promise<string> {
  const existing = await deps.store.findCustomer(userId);
  if (existing !== null) {
    if (!CUSTOMER_ID_PATTERN.test(existing)) throw new BillingError();
    return existing;
  }
  const created = await deps.stripe.createCustomer(userId, customerIdempotencyKey(userId));
  if (!CUSTOMER_ID_PATTERN.test(created)) throw new BillingError();
  const stored = await deps.store.saveCustomer(userId, created);
  if (!CUSTOMER_ID_PATTERN.test(stored)) throw new BillingError();
  return stored;
}

function requireUrl(url: string | null, prefix: string): string {
  if (typeof url !== "string" || !url.startsWith(prefix)) throw new BillingError();
  return url;
}

export async function handleBillingRequest(
  req: Request,
  deps: BillingDeps,
): Promise<Response> {
  try {
    if (req.method === "OPTIONS") {
      return new Response("ok", { status: 200, headers: CORS_HEADERS });
    }
    if (req.method !== "POST") {
      return jsonResponse(405, { error: "method_not_allowed" }, { Allow: "POST, OPTIONS" });
    }

    const token = readBearerToken(req);
    if (!token) return jsonResponse(401, { error: "unauthorized" });

    const auth = await deps.authenticate(token);
    if (!auth.ok) {
      if (auth.reason === "unavailable") {
        return jsonResponse(503, { error: "billing_unavailable" });
      }
      return jsonResponse(401, { error: "unauthorized" });
    }

    const request = parseBillingRequest(await readJsonBody(req));
    if (!request) return jsonResponse(400, { error: "invalid_request" });

    const config = deps.loadConfig();
    const urls = returnUrls(pickOrigin(req.headers.get("origin")));

    if (request.action === "portal") {
      const customerId = await deps.store.findCustomer(auth.userId);
      if (customerId === null) return jsonResponse(409, { error: "no_billing_account" });
      if (!CUSTOMER_ID_PATTERN.test(customerId)) throw new BillingError();
      const url = await deps.stripe.createPortalSession(customerId, urls.portalReturn);
      return jsonResponse(200, { url: requireUrl(url, PORTAL_URL_PREFIX) });
    }

    const customerId = await ensureCustomer(auth.userId, deps);
    const statuses = await deps.stripe.listSubscriptionStatuses(customerId);
    if (statuses.some((status) => OPEN_SUBSCRIPTION_STATUSES.includes(status))) {
      return jsonResponse(409, { error: "already_subscribed" });
    }
    const url = await deps.stripe.createCheckoutSession({
      customerId,
      priceId: config.prices[request.plan],
      userId: auth.userId,
      successUrl: urls.success,
      cancelUrl: urls.cancel,
    });
    return jsonResponse(200, { url: requireUrl(url, CHECKOUT_URL_PREFIX) });
  } catch {
    // ConfigError, BillingError, Stripe and database failures: no details out.
    return jsonResponse(503, { error: "billing_unavailable" });
  }
}
