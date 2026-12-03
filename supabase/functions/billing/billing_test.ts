import {
  ALLOWED_ORIGINS,
  authenticateAccessToken,
  BillingError,
  checkoutSessionParams,
  ConfigError,
  CORS_HEADERS,
  customerIdempotencyKey,
  handleBillingRequest,
  isTestSecretKey,
  LEGACY_ORIGIN,
  loadBillingConfig,
  parseBillingRequest,
  pickOrigin,
  PRODUCTION_ORIGIN,
  type AuthClient,
  type BillingDeps,
  type CheckoutParams,
} from "./billing.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const ANON_KEY = "public-anon-key";
const SERVICE_KEY = "service-role-key";
const URL_ = "https://example.supabase.test";
const PRICES = { pro: "price_ProMonthly", agency: "price_AgencyMonthly" };
const CHECKOUT_URL = "https://checkout.stripe.com/c/pay/cs_test_123";
const PORTAL_URL = "https://billing.stripe.com/p/session/test_123";

function assert(condition: unknown, message = "assertion failed"): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEquals(actual: unknown, expected: unknown, message?: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${message ? `${message}: ` : ""}expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`,
    );
  }
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  const parsed: unknown = await response.json();
  assert(parsed && typeof parsed === "object" && !Array.isArray(parsed), "response is not an object");
  return parsed as Record<string, unknown>;
}

function post(
  body: unknown,
  init: { token?: string | null; authorization?: string; origin?: string; raw?: string } = {},
): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (init.authorization !== undefined) headers.authorization = init.authorization;
  else if (init.token !== null) headers.authorization = `Bearer ${init.token ?? "signed-user-access-token"}`;
  if (init.origin !== undefined) headers.origin = init.origin;
  return new Request("https://example.test/functions/v1/billing", {
    method: "POST",
    headers,
    body: init.raw ?? JSON.stringify(body),
  });
}

interface FakeState {
  storedCustomer: string | null;
  statuses: string[];
  checkoutUrl: string | null;
  portalUrl: string | null;
  saveFails: boolean;
  calls: string[];
  checkoutParams: CheckoutParams[];
}

function deps(overrides: Partial<FakeState> = {}, extra: Partial<BillingDeps> = {}) {
  const state: FakeState = {
    storedCustomer: null,
    statuses: [],
    checkoutUrl: CHECKOUT_URL,
    portalUrl: PORTAL_URL,
    saveFails: false,
    calls: [],
    checkoutParams: [],
    ...overrides,
  };
  const d: BillingDeps = {
    authenticate: (token) => {
      state.calls.push(`auth:${token}`);
      return Promise.resolve({ ok: true, userId: USER_ID });
    },
    loadConfig: () => {
      state.calls.push("config");
      return { prices: PRICES };
    },
    store: {
      findCustomer: (userId) => {
        state.calls.push(`find:${userId}`);
        return Promise.resolve(state.storedCustomer);
      },
      saveCustomer: (userId, customerId) => {
        state.calls.push(`save:${userId}:${customerId}`);
        if (state.saveFails) return Promise.reject(new BillingError());
        state.storedCustomer ??= customerId;
        return Promise.resolve(state.storedCustomer);
      },
    },
    stripe: {
      createCustomer: (userId, key) => {
        state.calls.push(`createCustomer:${userId}:${key}`);
        return Promise.resolve("cus_New123");
      },
      listSubscriptionStatuses: (customerId) => {
        state.calls.push(`listSubs:${customerId}`);
        return Promise.resolve(state.statuses);
      },
      createCheckoutSession: (params) => {
        state.calls.push(`checkout:${params.customerId}:${params.priceId}`);
        state.checkoutParams.push(params);
        return Promise.resolve(state.checkoutUrl);
      },
      createPortalSession: (customerId, returnUrl) => {
        state.calls.push(`portal:${customerId}:${returnUrl}`);
        return Promise.resolve(state.portalUrl);
      },
    },
    ...extra,
  };
  return { d, state };
}

const stripeWrites = (calls: string[]) =>
  calls.filter((c) => c.startsWith("createCustomer") || c.startsWith("checkout") || c.startsWith("portal"));

// --- checkout ---

Deno.test("checkout for a new user creates and stores one customer, then a session", async () => {
  const { d, state } = deps();
  const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
  assertEquals(response.status, 200);
  assertEquals(await readBody(response), { url: CHECKOUT_URL });
  assertEquals(state.calls, [
    "auth:signed-user-access-token",
    "config",
    `find:${USER_ID}`,
    `createCustomer:${USER_ID}:adoptimize-customer-${USER_ID}`,
    `save:${USER_ID}:cus_New123`,
    "listSubs:cus_New123",
    `checkout:cus_New123:${PRICES.pro}`,
  ]);
  assertEquals(state.checkoutParams[0], {
    customerId: "cus_New123",
    priceId: PRICES.pro,
    userId: USER_ID,
    successUrl: `${PRODUCTION_ORIGIN}/settings?billing=success`,
    cancelUrl: `${PRODUCTION_ORIGIN}/pricing?billing=cancelled`,
  });
  assertEquals(response.headers.get("cache-control"), "no-store");
});

Deno.test("checkout reuses the stored customer and maps agency server-side", async () => {
  const { d, state } = deps({ storedCustomer: "cus_Existing1" });
  const response = await handleBillingRequest(post({ action: "checkout", plan: "agency" }), d);
  assertEquals(response.status, 200);
  assert(!state.calls.some((c) => c.startsWith("createCustomer")), "customer created twice");
  assert(!state.calls.some((c) => c.startsWith("save:")), "customer saved twice");
  assertEquals(state.checkoutParams[0].priceId, PRICES.agency);
  assertEquals(state.checkoutParams[0].customerId, "cus_Existing1");
});

Deno.test("a parallel request that stored a customer first wins", async () => {
  const { d, state } = deps();
  d.store.saveCustomer = (userId, customerId) => {
    state.calls.push(`save:${userId}:${customerId}`);
    return Promise.resolve("cus_StoredFirst");
  };
  const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
  assertEquals(response.status, 200);
  assertEquals(state.checkoutParams[0].customerId, "cus_StoredFirst");
});

Deno.test("if the customer cannot be stored, no Checkout session is created", async () => {
  const { d, state } = deps({ saveFails: true });
  const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
  assertEquals(response.status, 503);
  assertEquals(await readBody(response), { error: "billing_unavailable" });
  assert(!state.calls.some((c) => c.startsWith("checkout")), "session created for an unsaved customer");
});

Deno.test("an open subscription blocks a second checkout with 409", async () => {
  for (const status of ["active", "trialing", "past_due", "unpaid", "paused", "incomplete"]) {
    const { d, state } = deps({ storedCustomer: "cus_Existing1", statuses: ["canceled", status] });
    const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
    assertEquals(response.status, 409, status);
    assertEquals(await readBody(response), { error: "already_subscribed" });
    assert(!state.calls.some((c) => c.startsWith("checkout")), `session created with ${status}`);
  }
});

Deno.test("ended subscriptions do not block a new checkout", async () => {
  const { d } = deps({ storedCustomer: "cus_Existing1", statuses: ["canceled", "incomplete_expired"] });
  const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
  assertEquals(response.status, 200);
});

Deno.test("a session URL that is not Stripe Checkout is never returned", async () => {
  for (const url of [null, "https://evil.example/checkout", "http://checkout.stripe.com/x"]) {
    const { d } = deps({ checkoutUrl: url });
    const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
    assertEquals(response.status, 503, String(url));
  }
});

// --- request validation ---

Deno.test("only {action, plan} is accepted; prices, amounts, URLs and user ids are rejected", async () => {
  const bodies: unknown[] = [
    { action: "checkout", plan: "pro", priceId: "price_cheap" },
    { action: "checkout", plan: "pro", price: "price_cheap" },
    { action: "checkout", plan: "pro", amount: 1 },
    { action: "checkout", plan: "pro", successUrl: "https://evil.example" },
    { action: "checkout", plan: "pro", userId: OTHER_USER_ID },
    { action: "checkout", plan: "starter" },
    { action: "checkout", plan: "price_ProMonthly" },
    { action: "checkout" },
    { action: "portal", returnUrl: "https://evil.example" },
    { action: "refund" },
    { plan: "pro" },
    [],
    "checkout",
    null,
  ];
  for (const body of bodies) {
    const { d, state } = deps();
    const response = await handleBillingRequest(post(body), d);
    assertEquals(response.status, 400, JSON.stringify(body));
    assertEquals(await readBody(response), { error: "invalid_request" });
    assertEquals(stripeWrites(state.calls), [], "nothing may reach Stripe");
  }
});

Deno.test("malformed and oversized bodies get 400", async () => {
  for (const raw of ["{", "", "not json", JSON.stringify({ action: "portal", pad: "x".repeat(2000) })]) {
    const { d, state } = deps();
    const response = await handleBillingRequest(post(null, { raw }), d);
    assertEquals(response.status, 400);
    assertEquals(stripeWrites(state.calls), []);
  }
});

Deno.test("parseBillingRequest accepts exactly the two shapes", () => {
  assertEquals(parseBillingRequest({ action: "checkout", plan: "pro" }), { action: "checkout", plan: "pro" });
  assertEquals(parseBillingRequest({ plan: "agency", action: "checkout" }), { action: "checkout", plan: "agency" });
  assertEquals(parseBillingRequest({ action: "portal" }), { action: "portal" });
  assertEquals(parseBillingRequest({ action: "portal", plan: "pro" }), null);
});

// --- origins ---

Deno.test("return URLs come only from the allowlist; other origins get production", async () => {
  assertEquals(PRODUCTION_ORIGIN, "https://adoptimize.odako.dev");
  assertEquals(ALLOWED_ORIGINS, [
    "http://localhost:8080",
    "https://adoptimize.odako.dev",
    "https://adoptimize-030ba79e.vercel.app",
  ]);
  assertEquals(pickOrigin("http://localhost:8080"), "http://localhost:8080");
  for (const origin of [
    null,
    "https://evil.example",
    "http://localhost:8081",
    "https://adoptimize.odako.dev.evil.example",
    "https://adoptimize-030ba79e.vercel.app.evil.example",
    "http://adoptimize.odako.dev",
    "https://odako.dev",
    "null",
  ]) {
    assertEquals(pickOrigin(origin), PRODUCTION_ORIGIN, String(origin));
  }

  const local = deps();
  await handleBillingRequest(post({ action: "checkout", plan: "pro" }, { origin: "http://localhost:8080" }), local.d);
  assertEquals(local.state.checkoutParams[0].successUrl, "http://localhost:8080/settings?billing=success");

  const evil = deps();
  await handleBillingRequest(post({ action: "checkout", plan: "pro" }, { origin: "https://evil.example" }), evil.d);
  assertEquals(evil.state.checkoutParams[0].successUrl, `${PRODUCTION_ORIGIN}/settings?billing=success`);
  assertEquals(evil.state.checkoutParams[0].cancelUrl, `${PRODUCTION_ORIGIN}/pricing?billing=cancelled`);
});

Deno.test("the new domain and, during the move, the old Vercel address each get their own return URLs", async () => {
  for (const origin of ["https://adoptimize.odako.dev", LEGACY_ORIGIN]) {
    assertEquals(pickOrigin(origin), origin);
    const checkout = deps();
    await handleBillingRequest(post({ action: "checkout", plan: "pro" }, { origin }), checkout.d);
    assertEquals(checkout.state.checkoutParams[0].successUrl, `${origin}/settings?billing=success`);
    assertEquals(checkout.state.checkoutParams[0].cancelUrl, `${origin}/pricing?billing=cancelled`);

    const portal = deps({ storedCustomer: "cus_Existing1" });
    await handleBillingRequest(post({ action: "portal" }, { origin }), portal.d);
    assert(portal.state.calls.includes(`portal:cus_Existing1:${origin}/settings`), origin);
  }
});

// --- portal ---

Deno.test("portal opens for the stored customer with the allowlisted return URL", async () => {
  const { d, state } = deps({ storedCustomer: "cus_Existing1" });
  const response = await handleBillingRequest(post({ action: "portal" }, { origin: "http://localhost:8080" }), d);
  assertEquals(response.status, 200);
  assertEquals(await readBody(response), { url: PORTAL_URL });
  assert(state.calls.includes("portal:cus_Existing1:http://localhost:8080/settings"));
  assert(!state.calls.some((c) => c.startsWith("createCustomer")), "portal must not create customers");
});

Deno.test("portal without a customer is 409 and creates nothing", async () => {
  const { d, state } = deps();
  const response = await handleBillingRequest(post({ action: "portal" }), d);
  assertEquals(response.status, 409);
  assertEquals(await readBody(response), { error: "no_billing_account" });
  assertEquals(stripeWrites(state.calls), []);
});

Deno.test("a portal URL that is not Stripe's is never returned", async () => {
  const { d } = deps({ storedCustomer: "cus_Existing1", portalUrl: "https://evil.example/p" });
  const response = await handleBillingRequest(post({ action: "portal" }), d);
  assertEquals(response.status, 503);
});

// --- auth, methods, errors ---

Deno.test("missing or malformed credentials get 401 and touch nothing", async () => {
  const requests = [
    post({ action: "portal" }, { token: null }),
    post({ action: "portal" }, { authorization: "Basic abc" }),
    post({ action: "portal" }, { authorization: "Bearer a b" }),
    post({ action: "portal" }, { token: "x".repeat(8193) }),
  ];
  for (const request of requests) {
    const { d, state } = deps();
    const response = await handleBillingRequest(request, d);
    assertEquals(response.status, 401);
    assertEquals(await readBody(response), { error: "unauthorized" });
    assertEquals(state.calls, []);
    assertEquals(request.bodyUsed, false, "body read before auth");
  }
});

Deno.test("rejected tokens get 401 and an Auth outage gets 503", async () => {
  for (const reason of ["unauthorized", "unavailable"] as const) {
    const { d, state } = deps({}, {
      authenticate: () => Promise.resolve({ ok: false, reason }),
    });
    const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
    assertEquals(response.status, reason === "unauthorized" ? 401 : 503);
    assertEquals(stripeWrites(state.calls), []);
  }
});

Deno.test("missing or live configuration returns 503 before Stripe is called", async () => {
  const { d, state } = deps({}, {
    loadConfig: () => {
      throw new ConfigError();
    },
  });
  const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
  assertEquals(response.status, 503);
  assertEquals(await readBody(response), { error: "billing_unavailable" });
  assertEquals(stripeWrites(state.calls), []);
});

Deno.test("Stripe errors never echo their message", async () => {
  const { d } = deps();
  d.stripe.createCustomer = () =>
    Promise.reject(new Error("No such price: 'price_secret' sk_test_leak pat@example.com"));
  const response = await handleBillingRequest(post({ action: "checkout", plan: "pro" }), d);
  assertEquals(response.status, 503);
  const text = await response.text();
  assert(!text.includes("price_secret") && !text.includes("sk_test") && !text.includes("pat@"), "detail leaked");
});

Deno.test("only POST and OPTIONS are accepted", async () => {
  const options = await handleBillingRequest(
    new Request("https://example.test/functions/v1/billing", { method: "OPTIONS" }),
    deps().d,
  );
  assertEquals(options.status, 200);
  assertEquals(options.headers.get("access-control-allow-methods"), CORS_HEADERS["Access-Control-Allow-Methods"]);
  for (const method of ["GET", "DELETE", "PUT"]) {
    const { d, state } = deps();
    const response = await handleBillingRequest(
      new Request("https://example.test/functions/v1/billing", {
        method,
        headers: { authorization: "Bearer signed-user-access-token" },
      }),
      d,
    );
    assertEquals(response.status, 405);
    assertEquals(response.headers.get("allow"), "POST, OPTIONS");
    assertEquals(state.calls, []);
  }
});

// --- configuration ---

const goodEnv = {
  supabaseUrl: URL_,
  anonKey: ANON_KEY,
  serviceRoleKey: SERVICE_KEY,
  stripeSecretKey: "rk_test_abc123",
  pricePro: PRICES.pro,
  priceAgency: PRICES.agency,
};

function throwsConfig(fn: () => unknown, label: string) {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  assert(thrown instanceof ConfigError, `${label} should throw ConfigError`);
}

Deno.test("configuration accepts only test-mode keys and two distinct price ids", () => {
  assertEquals(loadBillingConfig(goodEnv), { prices: PRICES });
  assertEquals(loadBillingConfig({ ...goodEnv, stripeSecretKey: "sk_test_abc" }).prices, PRICES);
  assert(isTestSecretKey("rk_test_abc") && isTestSecretKey("sk_test_abc"));
  for (const key of ["sk_live_abc", "rk_live_abc", "pk_test_abc", "", "sk_test_"]) {
    assert(!isTestSecretKey(key), key);
    throwsConfig(() => loadBillingConfig({ ...goodEnv, stripeSecretKey: key }), `key ${key}`);
  }
  throwsConfig(() => loadBillingConfig({ ...goodEnv, pricePro: "" }), "missing pro price");
  throwsConfig(() => loadBillingConfig({ ...goodEnv, priceAgency: "prod_123" }), "product id as price");
  throwsConfig(() => loadBillingConfig({ ...goodEnv, priceAgency: PRICES.pro }), "same price twice");
  throwsConfig(() => loadBillingConfig({ ...goodEnv, serviceRoleKey: " " }), "missing service key");
});

Deno.test("the customer idempotency key is derived from the user id", () => {
  assertEquals(customerIdempotencyKey(USER_ID), `adoptimize-customer-${USER_ID}`);
});

// --- authenticateAccessToken (same rules as delete-account) ---

function authClient(result: { user?: Record<string, unknown> | null; error?: unknown }, calls: string[]) {
  return (url: string, key: string): AuthClient => {
    calls.push(`client:${url}:${key}`);
    return {
      auth: {
        getUser: (jwt: string) => {
          calls.push(`getUser:${jwt}`);
          return Promise.resolve({ data: { user: (result.user ?? null) as never }, error: result.error ?? null });
        },
      },
    };
  };
}

const authEnv = (createAuthClient: (url: string, key: string) => AuthClient) => ({
  supabaseUrl: URL_,
  anonKey: ANON_KEY,
  serviceRoleKey: SERVICE_KEY,
  createAuthClient,
});

Deno.test("the anon and service keys are rejected as tokens without calling Auth", async () => {
  for (const token of [ANON_KEY, SERVICE_KEY]) {
    const calls: string[] = [];
    const result = await authenticateAccessToken(token, authEnv(authClient({ user: { id: USER_ID } }, calls)));
    assertEquals(result, { ok: false, reason: "unauthorized" });
    assertEquals(calls, []);
  }
});

Deno.test("verified users pass; anonymous, malformed and outage cases do not", async () => {
  assertEquals(
    await authenticateAccessToken("jwt", authEnv(authClient({ user: { id: USER_ID } }, []))),
    { ok: true, userId: USER_ID },
  );
  for (const user of [null, { id: USER_ID, is_anonymous: true }, { id: USER_ID, app_metadata: { provider: "anonymous" } }, { id: "nope" }]) {
    assertEquals(await authenticateAccessToken("jwt", authEnv(authClient({ user }, []))), { ok: false, reason: "unauthorized" });
  }
  assertEquals(
    await authenticateAccessToken("jwt", authEnv(authClient({ error: { name: "AuthRetryableFetchError", status: 0 } }, []))),
    { ok: false, reason: "unavailable" },
  );
});

// --- Checkout Session body ---

Deno.test("Checkout Session pins USD (Adaptive Pricing off) and carries only server-side values", async () => {
  const body = checkoutSessionParams({
    customerId: "cus_123",
    priceId: PRICES.pro,
    userId: USER_ID,
    successUrl: `${PRODUCTION_ORIGIN}/settings?billing=success`,
    cancelUrl: `${PRODUCTION_ORIGIN}/pricing?billing=cancelled`,
  });
  assertEquals(body, {
    mode: "subscription",
    customer: "cus_123",
    line_items: [{ price: PRICES.pro, quantity: 1 }],
    client_reference_id: USER_ID,
    subscription_data: { metadata: { supabase_user_id: USER_ID } },
    success_url: `${PRODUCTION_ORIGIN}/settings?billing=success`,
    cancel_url: `${PRODUCTION_ORIGIN}/pricing?billing=cancelled`,
    adaptive_pricing: { enabled: false },
  });
  const index = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assert(
    index.includes("checkout.sessions.create(checkoutSessionParams(params))"),
    "index.ts must build the Checkout Session with checkoutSessionParams",
  );
});

// --- source text ---

Deno.test("function source logs nothing, reads keys from env, sends no email to Stripe", async () => {
  for (const file of ["./index.ts", "./billing.ts"]) {
    const source = await Deno.readTextFile(new URL(file, import.meta.url));
    assert(!/console\./.test(source), `${file} logs`);
    assert(!/(sk|rk)_(test|live)_[A-Za-z0-9]{6,}/.test(source), `${file} has a hard-coded Stripe key`);
    assert(!source.includes("eyJ"), `${file} has a hard-coded JWT`);
  }
  const index = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  for (const name of ["STRIPE_SECRET_KEY", "STRIPE_PRICE_PRO", "STRIPE_PRICE_AGENCY", "SUPABASE_SERVICE_ROLE_KEY"]) {
    assert(index.includes(`readEnv("${name}")`), `${name} not read from env`);
  }
  assert(!/email\s*:/.test(index), "account email must not be sent to Stripe");
  assert(index.includes("idempotencyKey"), "customer creation must be idempotent");
});

Deno.test("config.toml keeps JWT verification on for billing and off only for the webhook", async () => {
  const toml = await Deno.readTextFile(new URL("../../config.toml", import.meta.url));
  assert(/\[functions\.billing\]\s*\nenabled = true\s*\nverify_jwt = true/.test(toml), "billing must verify JWTs");
  assert(/\[functions\.stripe-webhook\]\s*\nenabled = true\s*\nverify_jwt = false/.test(toml), "webhook entry");
  assert(/\[functions\.delete-account\]\s*\nenabled = true\s*\nverify_jwt = true/.test(toml));
  assert(/\[functions\.analyze-ad-account\]\s*\nenabled = true\s*\nverify_jwt = true/.test(toml));
});
