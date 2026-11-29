import Stripe from "stripe";
import { verifyStripeEvent } from "./verify.ts";
import {
  ConfigError,
  handleWebhookRequest,
  loadWebhookConfig,
  MAX_BODY_BYTES,
  subscriptionIdFromEvent,
  toSubscriptionRow,
  type SubscriptionRow,
  type SubscriptionSnapshot,
  type VerifiedEvent,
  type WebhookDeps,
} from "./webhook.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SECRET = "whsec_testsecret123";
const PRICE_PRO = "price_ProMonthly";
const PRICE_AGENCY = "price_AgencyMonthly";
const NOW = new Date("2026-11-29T12:00:00.000Z");
const stripe = new Stripe("sk_test_signature_only_not_used_for_calls");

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
  return (await response.json()) as Record<string, unknown>;
}

function event(type: string, object: Record<string, unknown>, livemode = false) {
  return { id: "evt_test_1", object: "event", type, livemode, data: { object } };
}

async function signedRequest(payload: unknown, opts: { secret?: string; timestamp?: number } = {}) {
  const body = JSON.stringify(payload);
  const header = await stripe.webhooks.generateTestHeaderStringAsync({
    payload: body,
    secret: opts.secret ?? SECRET,
    timestamp: opts.timestamp,
  });
  return new Request("https://example.test/functions/v1/stripe-webhook", {
    method: "POST",
    headers: { "stripe-signature": header, "content-type": "application/json" },
    body,
  });
}

const snapshot = (overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot => ({
  id: "sub_Abc123",
  customerId: "cus_Abc123",
  status: "active",
  priceId: PRICE_PRO,
  cancelAtPeriodEnd: false,
  cancelAt: null,
  currentPeriodEnd: 1_798_000_000,
  ...overrides,
});

interface FakeState {
  subscription: SubscriptionSnapshot | null | Error;
  userId: string | null;
  upsertResult: "ok" | "user_missing" | Error;
  calls: string[];
  rows: SubscriptionRow[];
}

function deps(overrides: Partial<FakeState> = {}, extra: Partial<WebhookDeps> = {}) {
  const state: FakeState = {
    subscription: snapshot(),
    userId: USER_ID,
    upsertResult: "ok",
    calls: [],
    rows: [],
    ...overrides,
  };
  const d: WebhookDeps = {
    now: () => NOW,
    loadConfig: () => ({ webhookSecret: SECRET, planByPrice: { [PRICE_PRO]: "pro", [PRICE_AGENCY]: "agency" } }),
    // The real verifier, with the real SDK.
    verify: (raw, sig, secret) => verifyStripeEvent(stripe, raw, sig, secret),
    retrieveSubscription: (id) => {
      state.calls.push(`retrieve:${id}`);
      const s = state.subscription;
      return s instanceof Error ? Promise.reject(s) : Promise.resolve(s);
    },
    findUserByCustomer: (customerId) => {
      state.calls.push(`find:${customerId}`);
      return Promise.resolve(state.userId);
    },
    upsertSubscription: (row) => {
      state.calls.push(`upsert:${row.stripe_subscription_id}`);
      state.rows.push(row);
      const r = state.upsertResult;
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
    forgetCustomer: (customerId) => {
      state.calls.push(`forget:${customerId}`);
      return Promise.resolve();
    },
    ...extra,
  };
  return { d, state };
}

const writes = (calls: string[]) => calls.filter((c) => c.startsWith("upsert") || c.startsWith("forget"));

// --- signature ---

Deno.test("a correctly signed subscription event re-reads Stripe and upserts the row", async () => {
  const { d, state } = deps();
  const response = await handleWebhookRequest(
    await signedRequest(event("customer.subscription.updated", { id: "sub_Abc123", status: "canceled" })),
    d,
  );
  assertEquals(response.status, 200);
  assertEquals(await readBody(response), { received: true });
  assertEquals(state.calls, ["retrieve:sub_Abc123", "find:cus_Abc123", "upsert:sub_Abc123"]);
  // The payload said canceled; Stripe's current state (active) is what gets stored.
  assertEquals(state.rows[0], {
    stripe_subscription_id: "sub_Abc123",
    user_id: USER_ID,
    stripe_customer_id: "cus_Abc123",
    plan: "pro",
    price_id: PRICE_PRO,
    status: "active",
    cancel_at_period_end: false,
    cancel_at: null,
    current_period_end: new Date(1_798_000_000 * 1000).toISOString(),
    updated_at: NOW.toISOString(),
  });
});

Deno.test("missing, wrong, tampered and stale signatures get 400 and write nothing", async () => {
  const payload = event("customer.subscription.updated", { id: "sub_Abc123" });
  const good = await signedRequest(payload);
  const goodHeader = good.headers.get("stripe-signature")!;
  const body = JSON.stringify(payload);

  const cases: Request[] = [
    new Request("https://example.test/x", { method: "POST", body }),
    new Request("https://example.test/x", { method: "POST", headers: { "stripe-signature": "garbage" }, body }),
    await signedRequest(payload, { secret: "whsec_someoneelse" }),
    new Request("https://example.test/x", {
      method: "POST",
      headers: { "stripe-signature": goodHeader },
      body: body.replace("sub_Abc123", "sub_Evil999"),
    }),
    await signedRequest(payload, { timestamp: Math.floor(Date.now() / 1000) - 600 }),
    new Request("https://example.test/x", {
      method: "POST",
      headers: { "stripe-signature": "t=1,v1=" + "a".repeat(3000) },
      body,
    }),
  ];
  for (const [index, request] of cases.entries()) {
    const { d, state } = deps();
    const response = await handleWebhookRequest(request, d);
    assertEquals(response.status, 400, `case ${index}`);
    assertEquals(state.calls, [], `case ${index} reached Stripe or the database`);
  }
});

Deno.test("only POST is accepted and there are no CORS headers", async () => {
  for (const method of ["GET", "PUT", "DELETE", "OPTIONS"]) {
    const { d, state } = deps();
    const response = await handleWebhookRequest(new Request("https://example.test/x", { method }), d);
    assertEquals(response.status, 405, method);
    assertEquals(response.headers.get("allow"), "POST");
    assertEquals(response.headers.get("access-control-allow-origin"), null);
    assertEquals(state.calls, []);
  }
});

Deno.test("oversized bodies are refused before verification", async () => {
  const { d, state } = deps();
  const big = "x".repeat(MAX_BODY_BYTES + 1);
  const response = await handleWebhookRequest(
    new Request("https://example.test/x", { method: "POST", headers: { "stripe-signature": "t=1,v1=a" }, body: big }),
    d,
  );
  assertEquals(response.status, 413);
  assertEquals(state.calls, []);
});

Deno.test("missing configuration returns 500 so Stripe retries later", async () => {
  const { d, state } = deps({}, {
    loadConfig: () => {
      throw new ConfigError();
    },
  });
  const response = await handleWebhookRequest(
    await signedRequest(event("customer.subscription.updated", { id: "sub_Abc123" })),
    d,
  );
  assertEquals(response.status, 500);
  assertEquals(state.calls, []);
});

// --- events ---

Deno.test("checkout.session.completed syncs the session's subscription", async () => {
  for (const subscription of ["sub_Abc123", { id: "sub_Abc123", object: "subscription" }]) {
    const { d, state } = deps();
    const response = await handleWebhookRequest(
      await signedRequest(event("checkout.session.completed", { id: "cs_test_1", mode: "subscription", subscription })),
      d,
    );
    assertEquals(response.status, 200);
    assertEquals(writes(state.calls), ["upsert:sub_Abc123"]);
  }
});

Deno.test("a non-subscription checkout session is ignored", async () => {
  const { d, state } = deps();
  const response = await handleWebhookRequest(
    await signedRequest(event("checkout.session.completed", { id: "cs_test_1", mode: "payment", subscription: null })),
    d,
  );
  assertEquals(response.status, 200);
  assertEquals((await readBody(response)).ignored, "no_subscription");
  assertEquals(state.calls, []);
});

Deno.test("created, updated and deleted events all re-read and upsert (order does not matter)", async () => {
  const { d, state } = deps();
  // Delivered out of order: deleted first, then an older created.
  state.subscription = snapshot({ status: "canceled" });
  await handleWebhookRequest(await signedRequest(event("customer.subscription.deleted", { id: "sub_Abc123" })), d);
  await handleWebhookRequest(
    await signedRequest(event("customer.subscription.created", { id: "sub_Abc123", status: "incomplete" })),
    d,
  );
  await handleWebhookRequest(await signedRequest(event("customer.subscription.updated", { id: "sub_Abc123" })), d);
  assertEquals(state.rows.map((r) => r.status), ["canceled", "canceled", "canceled"],
    "every write reflects Stripe's current state, never the stale payload");
});

Deno.test("live-mode and unhandled events are acknowledged and ignored", async () => {
  const cases: Array<[unknown, string]> = [
    [event("customer.subscription.updated", { id: "sub_Abc123" }, true), "livemode"],
    [event("invoice.paid", { id: "in_1" }), "event_type"],
    [event("customer.created", { id: "cus_1" }), "event_type"],
  ];
  for (const [payload, note] of cases) {
    const { d, state } = deps();
    const response = await handleWebhookRequest(await signedRequest(payload), d);
    assertEquals(response.status, 200);
    assertEquals((await readBody(response)).ignored, note);
    assertEquals(state.calls, []);
  }
});

Deno.test("customer.deleted forgets the customer and its subscription rows", async () => {
  const { d, state } = deps();
  const response = await handleWebhookRequest(
    await signedRequest(event("customer.deleted", { id: "cus_Abc123", object: "customer" })),
    d,
  );
  assertEquals(response.status, 200);
  assertEquals(state.calls, ["forget:cus_Abc123"]);
});

Deno.test("an unknown price is stored with plan null", async () => {
  const { d, state } = deps({ subscription: snapshot({ priceId: "price_Other" }) });
  await handleWebhookRequest(await signedRequest(event("customer.subscription.updated", { id: "sub_Abc123" })), d);
  assertEquals(state.rows[0].plan, null);
  assertEquals(state.rows[0].price_id, "price_Other");
});

Deno.test("a subscription Stripe does not know is acknowledged without writing", async () => {
  const { d, state } = deps({ subscription: null });
  const response = await handleWebhookRequest(
    await signedRequest(event("customer.subscription.updated", { id: "sub_Missing1" })),
    d,
  );
  assertEquals(response.status, 200);
  assertEquals((await readBody(response)).ignored, "subscription_not_found");
  assertEquals(writes(state.calls), []);
});

Deno.test("customers this app did not create are ignored; nothing else is trusted", async () => {
  const { d, state } = deps({ userId: null });
  const response = await handleWebhookRequest(
    await signedRequest(event("customer.subscription.updated", {
      id: "sub_Abc123",
      metadata: { supabase_user_id: USER_ID },
    })),
    d,
  );
  assertEquals(response.status, 200);
  assertEquals((await readBody(response)).ignored, "unknown_customer");
  assertEquals(writes(state.calls), []);
});

Deno.test("a user deleted in the meantime is acknowledged so Stripe stops retrying", async () => {
  const { d } = deps({ upsertResult: "user_missing" });
  const response = await handleWebhookRequest(
    await signedRequest(event("customer.subscription.updated", { id: "sub_Abc123" })),
    d,
  );
  assertEquals(response.status, 200);
  assertEquals((await readBody(response)).ignored, "user_missing");
});

Deno.test("Stripe and database failures return 500 without details so Stripe retries", async () => {
  const failures: Array<Partial<FakeState>> = [
    { subscription: new Error("Stripe down sk_test_leak") },
    { upsertResult: new Error("db down pat@example.com") },
  ];
  for (const failure of failures) {
    const { d } = deps(failure);
    const response = await handleWebhookRequest(
      await signedRequest(event("customer.subscription.updated", { id: "sub_Abc123" })),
      d,
    );
    assertEquals(response.status, 500);
    const text = await response.text();
    assertEquals(JSON.parse(text), { error: "webhook_failed" });
  }
});

Deno.test("unexpected snapshots are ignored rather than stored", async () => {
  for (const bad of [snapshot({ status: "weird" }), snapshot({ customerId: "" }), snapshot({ id: "sub_Other1" })]) {
    const { d, state } = deps({ subscription: bad });
    const response = await handleWebhookRequest(
      await signedRequest(event("customer.subscription.updated", { id: "sub_Abc123" })),
      d,
    );
    assertEquals(response.status, 200);
    assertEquals(writes(state.calls), []);
  }
});

// --- mapping and config ---

Deno.test("row mapping converts timestamps and cancellation fields", () => {
  const row = toSubscriptionRow(
    snapshot({ priceId: PRICE_AGENCY, cancelAtPeriodEnd: true, cancelAt: 1_800_000_000, currentPeriodEnd: null }),
    USER_ID,
    { [PRICE_PRO]: "pro", [PRICE_AGENCY]: "agency" },
    NOW,
  );
  assertEquals(row.plan, "agency");
  assertEquals(row.cancel_at_period_end, true);
  assertEquals(row.cancel_at, "2027-01-15T08:00:00.000Z");
  assertEquals(row.current_period_end, null);
  // A price id like "constructor" must not resolve through the prototype.
  assertEquals(toSubscriptionRow(snapshot({ priceId: "constructor" }), USER_ID, {}, NOW).plan, null);
});

Deno.test("subscriptionIdFromEvent reads only the expected fields", () => {
  const e = (type: string, object: Record<string, unknown>): VerifiedEvent => ({ type, livemode: false, data: { object } });
  assertEquals(subscriptionIdFromEvent(e("customer.subscription.updated", { id: "sub_1" })), "sub_1");
  assertEquals(subscriptionIdFromEvent(e("checkout.session.completed", { mode: "subscription", subscription: "sub_2" })), "sub_2");
  assertEquals(subscriptionIdFromEvent(e("checkout.session.completed", { mode: "setup", subscription: "sub_3" })), null);
});

Deno.test("configuration requires test-mode keys, a whsec secret and two price ids", () => {
  const env = {
    supabaseUrl: "https://x.supabase.test",
    serviceRoleKey: "service",
    stripeSecretKey: "rk_test_abc",
    webhookSecret: SECRET,
    pricePro: PRICE_PRO,
    priceAgency: PRICE_AGENCY,
  };
  assertEquals(loadWebhookConfig(env).planByPrice, { [PRICE_PRO]: "pro", [PRICE_AGENCY]: "agency" });
  const bad = [
    { stripeSecretKey: "sk_live_abc" },
    { stripeSecretKey: "rk_live_abc" },
    { webhookSecret: "" },
    { webhookSecret: "secret" },
    { pricePro: "" },
    { priceAgency: PRICE_PRO },
    { serviceRoleKey: "" },
  ];
  for (const override of bad) {
    let thrown: unknown;
    try {
      loadWebhookConfig({ ...env, ...override });
    } catch (error) {
      thrown = error;
    }
    assert(thrown instanceof ConfigError, JSON.stringify(override));
  }
});

// --- source text ---

Deno.test("function source logs nothing and reads secrets only from the environment", async () => {
  for (const file of ["./index.ts", "./webhook.ts", "./verify.ts"]) {
    const source = await Deno.readTextFile(new URL(file, import.meta.url));
    assert(!/console\./.test(source), `${file} logs`);
    assert(!/(sk|rk)_(test|live)_[A-Za-z0-9]{6,}|whsec_[A-Za-z0-9]{6,}/.test(source), `${file} has a hard-coded secret`);
  }
  const index = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  for (const name of ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_PRO", "STRIPE_PRICE_AGENCY"]) {
    assert(index.includes(`readEnv("${name}")`), `${name} not read from env`);
  }
  const verify = await Deno.readTextFile(new URL("./verify.ts", import.meta.url));
  assert(verify.includes("constructEventAsync"), "signature must be verified");
  assert(!/constructEventAsync\([^)]*,\s*0\s*[,)]/.test(verify), "tolerance must not be disabled");
});

Deno.test("migration source text: RLS, owner-only select, explicit revokes, cascade", async () => {
  const sql = await Deno.readTextFile(
    new URL("../../migrations/20261129120000_billing_test_mode.sql", import.meta.url),
  );
  for (const table of ["billing_customers", "billing_subscriptions"]) {
    assert(sql.includes(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`), `${table} RLS`);
    assert(sql.includes(`REVOKE ALL ON TABLE public.${table} FROM PUBLIC, anon, authenticated, service_role;`));
    assert(sql.includes(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.${table} TO service_role;`));
  }
  assertEquals((sql.match(/REFERENCES auth\.users \(id\) ON DELETE CASCADE/g) ?? []).length, 2);
  assert(sql.includes("USING (user_id = (SELECT auth.uid()))"), "owner-only select");
  assert(sql.includes("GRANT SELECT ON TABLE public.billing_subscriptions TO authenticated;"));
  assert(!/GRANT[^;]*(INSERT|UPDATE|DELETE)[^;]*TO\s+(anon|authenticated|PUBLIC)/i.test(sql), "client writes");
  assert(!/GRANT[^;]*billing_customers[^;]*TO\s+(anon|authenticated)/i.test(sql), "client access to customers");
  assert(!/FOR\s+(INSERT|UPDATE|DELETE)\b/i.test(sql), "no write policy");
  const forAll = (sql.match(/FOR ALL/g) ?? []).length;
  const restrictiveForAll = (sql.match(/AS RESTRICTIVE\s+FOR ALL/g) ?? []).length;
  assertEquals(forAll, restrictiveForAll, "every FOR ALL policy must be restrictive");
});
