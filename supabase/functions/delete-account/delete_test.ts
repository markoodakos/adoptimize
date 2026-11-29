import {
  assertDeleteConfig,
  authenticateAccessToken,
  ConfigError,
  CORS_HEADERS,
  deleteAuthUser,
  deleteStripeCustomer,
  DeleteUserError,
  isMissingStripeResource,
  StripeCleanupError,
  handleDeleteRequest,
  purgeAnalyzeUsage,
  PurgeError,
  PURGE_USAGE_RPC,
  type AdminClient,
  type AuthClient,
  type DeleteDeps,
  type PurgeClient,
} from "./delete.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const ANON_KEY = "public-anon-key";
const SERVICE_KEY = "service-role-key";
const URL_ = "https://example.supabase.test";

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

async function assertRejects(fn: () => Promise<unknown>, type: new () => Error): Promise<void> {
  try {
    await fn();
  } catch (error) {
    assert(error instanceof type, `expected ${type.name} but got ${String(error)}`);
    return;
  }
  throw new Error(`expected ${type.name} to be thrown`);
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  const parsed: unknown = await response.json();
  assert(parsed && typeof parsed === "object" && !Array.isArray(parsed), "response is not an object");
  return parsed as Record<string, unknown>;
}

function post(init: { token?: string | null; authorization?: string; body?: string } = {}): Request {
  const headers: Record<string, string> = {};
  if (init.authorization !== undefined) headers.authorization = init.authorization;
  else if (init.token !== null) headers.authorization = `Bearer ${init.token ?? "signed-user-access-token"}`;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new Request("https://example.test/functions/v1/delete-account", {
    method: "POST",
    headers,
    body: init.body,
  });
}

function deps(overrides: Partial<DeleteDeps> = {}): DeleteDeps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    authenticate: (token) => {
      calls.push(`auth:${token}`);
      return Promise.resolve({ ok: true, userId: USER_ID });
    },
    ensureConfigured: () => {
      calls.push("config");
    },
    deleteStripeCustomer: (userId) => {
      calls.push(`stripe:${userId}`);
      return Promise.resolve();
    },
    purgeUsage: (userId) => {
      calls.push(`purge:${userId}`);
      return Promise.resolve();
    },
    deleteUser: (userId) => {
      calls.push(`delete:${userId}`);
      return Promise.resolve();
    },
    ...overrides,
  };
}

const deleteCalls = (calls: string[]) =>
  calls.filter((call) =>
    call.startsWith("stripe:") || call.startsWith("purge:") || call.startsWith("delete:")
  );

// --- handleDeleteRequest ---

Deno.test("a signed-in user is deleted: Stripe customer, usage rows, then the auth user", async () => {
  const d = deps();
  const response = await handleDeleteRequest(post(), d);
  assertEquals(response.status, 200);
  assertEquals(await readBody(response), { success: true });
  assertEquals(d.calls, [
    "auth:signed-user-access-token",
    "config",
    `stripe:${USER_ID}`,
    `purge:${USER_ID}`,
    `delete:${USER_ID}`,
  ]);
  assertEquals(response.headers.get("cache-control"), "no-store");
  assertEquals(response.headers.get("access-control-allow-origin"), "*");
});

Deno.test("missing or malformed credentials get 401 and delete nothing", async () => {
  const requests = [
    post({ token: null }),
    post({ authorization: "Basic abc" }),
    post({ authorization: "Bearer" }),
    post({ authorization: "Bearer a b" }),
    post({ token: "x".repeat(8193) }),
  ];
  for (const request of requests) {
    const d = deps();
    const response = await handleDeleteRequest(request, d);
    assertEquals(response.status, 401);
    assertEquals(await readBody(response), { success: false, error: "unauthorized" });
    assertEquals(d.calls, [], "nothing past the token check may run");
  }
});

Deno.test("rejected tokens get 401 and an Auth outage gets 503; nothing is deleted", async () => {
  for (const reason of ["unauthorized", "unavailable"] as const) {
    const d = deps({ authenticate: () => Promise.resolve({ ok: false, reason }) });
    const response = await handleDeleteRequest(post(), d);
    assertEquals(response.status, reason === "unauthorized" ? 401 : 503);
    const body = await readBody(response);
    assertEquals(body.error, reason === "unauthorized" ? "unauthorized" : "deletion_unavailable");
    assertEquals(deleteCalls(d.calls), []);
  }
});

Deno.test("identity comes from the token only; the body is never read", async () => {
  const d = deps();
  const request = post({ body: JSON.stringify({ userId: OTHER_USER_ID, user_id: OTHER_USER_ID }) });
  const response = await handleDeleteRequest(request, d);
  assertEquals(response.status, 200);
  assertEquals(deleteCalls(d.calls), [`stripe:${USER_ID}`, `purge:${USER_ID}`, `delete:${USER_ID}`]);
  assert(!d.calls.some((call) => call.includes(OTHER_USER_ID)), "body user id was used");
  assertEquals(request.bodyUsed, false, "body was read");
});

Deno.test("missing configuration returns 503 before anything is deleted", async () => {
  const d = deps({
    ensureConfigured: () => {
      throw new ConfigError();
    },
  });
  const response = await handleDeleteRequest(post(), d);
  assertEquals(response.status, 503);
  assertEquals(await readBody(response), { success: false, error: "deletion_unavailable" });
  assertEquals(deleteCalls(d.calls), []);
});

Deno.test("a Stripe cleanup failure stops before usage rows or the auth user are touched", async () => {
  const d = deps({
    deleteStripeCustomer: (userId) => {
      d.calls.push(`stripe:${userId}`);
      return Promise.reject(new StripeCleanupError());
    },
  });
  const response = await handleDeleteRequest(post(), d);
  assertEquals(response.status, 503);
  assertEquals(await readBody(response), { success: false, error: "deletion_unavailable" });
  assertEquals(deleteCalls(d.calls), [`stripe:${USER_ID}`]);
});

Deno.test("a usage purge failure stops before the auth user is deleted", async () => {
  const d = deps({
    purgeUsage: (userId) => {
      d.calls.push(`purge:${userId}`);
      return Promise.reject(new PurgeError());
    },
  });
  const response = await handleDeleteRequest(post(), d);
  assertEquals(response.status, 503);
  assertEquals(await readBody(response), { success: false, error: "deletion_unavailable" });
  assertEquals(deleteCalls(d.calls), [`stripe:${USER_ID}`, `purge:${USER_ID}`]);
});

Deno.test("an auth delete failure returns a generic 503", async () => {
  const d = deps({
    deleteUser: (userId) => {
      d.calls.push(`delete:${userId}`);
      return Promise.reject(new DeleteUserError());
    },
  });
  const response = await handleDeleteRequest(post(), d);
  assertEquals(response.status, 503);
  assertEquals(await readBody(response), { success: false, error: "deletion_unavailable" });
  assertEquals(deleteCalls(d.calls), [`stripe:${USER_ID}`, `purge:${USER_ID}`, `delete:${USER_ID}`]);
});

Deno.test("unexpected errors never echo their message", async () => {
  const d = deps({
    deleteUser: () => Promise.reject(new Error("secret provider detail pat@example.com")),
  });
  const response = await handleDeleteRequest(post(), d);
  assertEquals(response.status, 503);
  const text = await response.text();
  assert(!text.includes("secret") && !text.includes("pat@example.com"), "error detail leaked");
});

Deno.test("only POST and OPTIONS are accepted", async () => {
  const options = await handleDeleteRequest(
    new Request("https://example.test/functions/v1/delete-account", { method: "OPTIONS" }),
    deps(),
  );
  assertEquals(options.status, 200);
  assertEquals(options.headers.get("access-control-allow-methods"), CORS_HEADERS["Access-Control-Allow-Methods"]);
  assertEquals(options.headers.get("access-control-allow-headers"), CORS_HEADERS["Access-Control-Allow-Headers"]);

  for (const method of ["GET", "DELETE", "PUT"]) {
    const d = deps();
    const response = await handleDeleteRequest(
      new Request("https://example.test/functions/v1/delete-account", {
        method,
        headers: { authorization: "Bearer signed-user-access-token" },
      }),
      d,
    );
    assertEquals(response.status, 405);
    assertEquals(response.headers.get("allow"), "POST, OPTIONS");
    assertEquals((await readBody(response)).error, "method_not_allowed");
    assertEquals(d.calls, []);
  }
});

// --- authenticateAccessToken ---

function authClient(result: { user?: Record<string, unknown> | null; error?: unknown }, calls: string[]) {
  return (url: string, key: string): AuthClient => {
    calls.push(`client:${url}:${key}`);
    return {
      auth: {
        getUser: (jwt: string) => {
          calls.push(`getUser:${jwt}`);
          return Promise.resolve({
            data: { user: (result.user ?? null) as never },
            error: result.error ?? null,
          });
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

Deno.test("the public anon key and the service key are rejected without calling Auth", async () => {
  for (const token of [ANON_KEY, SERVICE_KEY]) {
    const calls: string[] = [];
    const result = await authenticateAccessToken(token, authEnv(authClient({ user: { id: USER_ID } }, calls)));
    assertEquals(result, { ok: false, reason: "unauthorized" });
    assertEquals(calls, []);
  }
});

Deno.test("a verified user is accepted, using the anon key client", async () => {
  const calls: string[] = [];
  const result = await authenticateAccessToken("user-jwt", authEnv(authClient({ user: { id: USER_ID } }, calls)));
  assertEquals(result, { ok: true, userId: USER_ID });
  assertEquals(calls, [`client:${URL_}:${ANON_KEY}`, "getUser:user-jwt"]);
});

Deno.test("anonymous, missing, deleted and malformed users are unauthorized", async () => {
  const cases: Array<{ user?: Record<string, unknown> | null; error?: unknown }> = [
    { user: null },
    { user: { id: USER_ID, is_anonymous: true } },
    { user: { id: USER_ID, role: "anon" } },
    { user: { id: USER_ID, app_metadata: { provider: "anonymous" } } },
    { user: { id: "not-a-uuid" } },
    { error: { name: "AuthApiError", status: 403, code: "user_not_found" } },
    { error: { name: "AuthApiError", status: 401 } },
    { error: { name: "AuthSessionMissingError" } },
  ];
  for (const entry of cases) {
    const result = await authenticateAccessToken("user-jwt", authEnv(authClient(entry, [])));
    assertEquals(result, { ok: false, reason: "unauthorized" }, JSON.stringify(entry));
  }
});

Deno.test("Auth outages and thrown client failures are unavailable", async () => {
  const cases = [
    { error: { name: "AuthRetryableFetchError", status: 0 } },
    { error: { name: "AuthUnknownError" } },
    { error: { name: "AuthApiError", status: 500 } },
    { error: "not an object" },
  ];
  for (const entry of cases) {
    const result = await authenticateAccessToken("user-jwt", authEnv(authClient(entry, [])));
    assertEquals(result, { ok: false, reason: "unavailable" }, JSON.stringify(entry));
  }
  const thrown = await authenticateAccessToken(
    "user-jwt",
    authEnv(() => {
      throw new Error("boom");
    }),
  );
  assertEquals(thrown, { ok: false, reason: "unavailable" });
  const unconfigured = await authenticateAccessToken("user-jwt", { ...authEnv(authClient({}, [])), anonKey: " " });
  assertEquals(unconfigured, { ok: false, reason: "unavailable" });
});

// --- purgeAnalyzeUsage ---

function purgeClient(result: { error: unknown } | Error, calls: string[]) {
  return (url: string, key: string): PurgeClient => {
    calls.push(`client:${url}:${key}`);
    return {
      rpc: (fn, args) => {
        calls.push(`rpc:${fn}:${args.p_user_id}`);
        return result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
      },
    };
  };
}

Deno.test("the usage purge calls the RPC with the service key and the token's user id", async () => {
  const calls: string[] = [];
  await purgeAnalyzeUsage(USER_ID, {
    supabaseUrl: URL_,
    serviceRoleKey: SERVICE_KEY,
    createPurgeClient: purgeClient({ error: null }, calls),
  });
  assertEquals(PURGE_USAGE_RPC, "delete_user_analyze_usage");
  assertEquals(calls, [`client:${URL_}:${SERVICE_KEY}`, `rpc:delete_user_analyze_usage:${USER_ID}`]);
});

Deno.test("usage purge failures throw PurgeError", async () => {
  const env = (result: { error: unknown } | Error) => ({
    supabaseUrl: URL_,
    serviceRoleKey: SERVICE_KEY,
    createPurgeClient: purgeClient(result, []),
  });
  await assertRejects(() => purgeAnalyzeUsage(USER_ID, env({ error: { message: "rpc_failed" } })), PurgeError);
  await assertRejects(() => purgeAnalyzeUsage(USER_ID, env(new Error("network"))), PurgeError);

  const calls: string[] = [];
  await assertRejects(
    () =>
      purgeAnalyzeUsage("not-a-uuid", {
        supabaseUrl: URL_,
        serviceRoleKey: SERVICE_KEY,
        createPurgeClient: purgeClient({ error: null }, calls),
      }),
    PurgeError,
  );
  await assertRejects(
    () => purgeAnalyzeUsage(USER_ID, { ...env({ error: null }), serviceRoleKey: "" }),
    PurgeError,
  );
  assertEquals(calls, [], "no client for an invalid user id");
});

// --- deleteAuthUser ---

function adminClient(result: { error: unknown } | Error, calls: string[]) {
  return (url: string, key: string): AdminClient => {
    calls.push(`client:${url}:${key}`);
    return {
      auth: {
        admin: {
          deleteUser: (id) => {
            calls.push(`deleteUser:${id}`);
            return result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
          },
        },
      },
    };
  };
}

const adminEnv = (result: { error: unknown } | Error, calls: string[] = []) => ({
  supabaseUrl: URL_,
  serviceRoleKey: SERVICE_KEY,
  createAdminClient: adminClient(result, calls),
});

Deno.test("the auth user is deleted with the service key", async () => {
  const calls: string[] = [];
  await deleteAuthUser(USER_ID, adminEnv({ error: null }, calls));
  assertEquals(calls, [`client:${URL_}:${SERVICE_KEY}`, `deleteUser:${USER_ID}`]);
});

Deno.test("a user that is already gone counts as deleted", async () => {
  await deleteAuthUser(USER_ID, adminEnv({ error: { status: 404, code: "user_not_found" } }));
  await deleteAuthUser(USER_ID, adminEnv({ error: { status: 404, code: null } }));
  await deleteAuthUser(USER_ID, adminEnv({ error: { code: "user_not_found" } }));
});

Deno.test("other auth delete failures throw DeleteUserError", async () => {
  await assertRejects(() => deleteAuthUser(USER_ID, adminEnv({ error: { status: 500, code: null } })), DeleteUserError);
  await assertRejects(() => deleteAuthUser(USER_ID, adminEnv({ error: { status: 403, code: "not_admin" } })), DeleteUserError);
  await assertRejects(() => deleteAuthUser(USER_ID, adminEnv(new Error("network"))), DeleteUserError);
  const calls: string[] = [];
  await assertRejects(() => deleteAuthUser("not-a-uuid", adminEnv({ error: null }, calls)), DeleteUserError);
  assertEquals(calls, [], "no client for an invalid user id");
});

// --- deleteStripeCustomer ---

function stripeEnv(
  opts: { customer?: string | null | Error; deleteResult?: unknown; key?: string } = {},
  calls: string[] = [],
) {
  return {
    stripeSecretKey: opts.key ?? "rk_test_abc123",
    findCustomer: (userId: string) => {
      calls.push(`find:${userId}`);
      const c = opts.customer === undefined ? "cus_Abc123" : opts.customer;
      return c instanceof Error ? Promise.reject(c) : Promise.resolve(c);
    },
    deleteCustomer: (customerId: string) => {
      calls.push(`del:${customerId}`);
      return opts.deleteResult === undefined ? Promise.resolve() : Promise.reject(opts.deleteResult);
    },
  };
}

Deno.test("the stored Stripe customer is deleted", async () => {
  const calls: string[] = [];
  await deleteStripeCustomer(USER_ID, stripeEnv({}, calls));
  assertEquals(calls, [`find:${USER_ID}`, "del:cus_Abc123"]);
});

Deno.test("a user who never subscribed skips Stripe and needs no Stripe key", async () => {
  const calls: string[] = [];
  await deleteStripeCustomer(USER_ID, stripeEnv({ customer: null, key: "" }, calls));
  assertEquals(calls, [`find:${USER_ID}`]);
});

Deno.test("a customer that is already gone in Stripe counts as deleted", async () => {
  await deleteStripeCustomer(USER_ID, stripeEnv({ deleteResult: { statusCode: 404, code: "resource_missing" } }));
  await deleteStripeCustomer(USER_ID, stripeEnv({ deleteResult: { statusCode: 404, code: null } }));
  await deleteStripeCustomer(USER_ID, stripeEnv({ deleteResult: { statusCode: null, code: "resource_missing" } }));
  assert(isMissingStripeResource({ statusCode: 404 }));
  assert(!isMissingStripeResource({ statusCode: 500 }) && !isMissingStripeResource("404"));
});

Deno.test("other Stripe failures, lookup failures and bad keys throw StripeCleanupError", async () => {
  await assertRejects(() => deleteStripeCustomer(USER_ID, stripeEnv({ deleteResult: { statusCode: 500, code: null } })), StripeCleanupError);
  await assertRejects(() => deleteStripeCustomer(USER_ID, stripeEnv({ deleteResult: { statusCode: 403, code: null } })), StripeCleanupError);
  await assertRejects(() => deleteStripeCustomer(USER_ID, stripeEnv({ deleteResult: new Error("network") })), StripeCleanupError);
  await assertRejects(() => deleteStripeCustomer(USER_ID, stripeEnv({ customer: new Error("db down") })), StripeCleanupError);
  await assertRejects(() => deleteStripeCustomer(USER_ID, stripeEnv({ customer: "not-a-customer" })), StripeCleanupError);
  for (const key of ["", "sk_live_abc", "rk_live_abc"]) {
    const calls: string[] = [];
    await assertRejects(() => deleteStripeCustomer(USER_ID, stripeEnv({ key }, calls)), StripeCleanupError);
    assert(!calls.some((c) => c.startsWith("del:")), `deleted with key "${key}"`);
  }
  const calls: string[] = [];
  await assertRejects(() => deleteStripeCustomer("not-a-uuid", stripeEnv({}, calls)), StripeCleanupError);
  assertEquals(calls, []);
});

// --- configuration ---

Deno.test("configuration needs the URL, the anon key and the service key", () => {
  assertDeleteConfig({ supabaseUrl: URL_, anonKey: ANON_KEY, serviceRoleKey: SERVICE_KEY });
  for (const missing of ["supabaseUrl", "anonKey", "serviceRoleKey"] as const) {
    let thrown: unknown;
    try {
      assertDeleteConfig({ supabaseUrl: URL_, anonKey: ANON_KEY, serviceRoleKey: SERVICE_KEY, [missing]: " " });
    } catch (error) {
      thrown = error;
    }
    assert(thrown instanceof ConfigError, `${missing} missing should throw ConfigError`);
  }
});

// --- source text ---

Deno.test("function source logs nothing and reads keys only from the environment", async () => {
  for (const file of ["./index.ts", "./delete.ts"]) {
    const source = await Deno.readTextFile(new URL(file, import.meta.url));
    assert(!/console\./.test(source), `${file} logs`);
    assert(!source.includes("eyJ"), `${file} has a hard-coded key`);
  }
  const index = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assert(index.includes('readEnv("SUPABASE_SERVICE_ROLE_KEY")'));
  assert(index.includes('readEnv("STRIPE_SECRET_KEY")'));
  assert(!/(sk|rk)_(test|live)_[A-Za-z0-9]{6,}/.test(index), "hard-coded Stripe key");
  assert(!index.includes("req.json") && !index.includes("req.text"), "index reads the body");
});

Deno.test("frontend calls delete-account with no user id and no debug output", async () => {
  const source = await Deno.readTextFile(
    new URL("../../../src/components/auth/DeleteAccountDialog.tsx", import.meta.url),
  );
  assert(source.includes('supabase.functions.invoke("delete-account"'), "frontend should use the configured client");
  assert(!/body\s*:/.test(source), "frontend sends a body");
  assert(!source.includes("user.id") && !source.includes("userId"), "frontend sends a user id");
  assert(!source.includes("console."), "frontend logs");
  assert(source.includes("state: { accountDeleted: true }"), "dialog should hand the sign-out to /");

  // The landing page signs out locally (the user no longer exists) before reading the session.
  const landing = await Deno.readTextFile(new URL("../../../src/pages/Landing.tsx", import.meta.url));
  assert(landing.includes('signOut({ scope: "local" })'), "landing should sign out locally");
  assert(landing.includes("accountDeleted"), "landing should handle the deletion state");
  assert(!landing.includes("console."), "landing logs");
});

Deno.test("migration source text only: definer, lock, sweep, grants, no global counter", async () => {
  const sql = await Deno.readTextFile(
    new URL("../../migrations/20261128120000_delete_user_analyze_usage.sql", import.meta.url),
  );
  assert(sql.includes("CREATE OR REPLACE FUNCTION public.delete_user_analyze_usage(p_user_id uuid)"));
  assert(sql.includes("SECURITY DEFINER"));
  assert(sql.includes("SET search_path = pg_catalog"));
  assert(sql.includes("pg_catalog.hashtextextended('adoptimize.analyze_usage.reservation'::text, 0)"),
    "must take the same advisory lock as reserve_analyze_attempt");
  assert(sql.includes("DELETE FROM public.analyze_usage_user_daily"));
  assert(sql.includes("DELETE FROM public.analyze_usage_user_cooldown"));
  assert(sql.includes("NOT EXISTS (SELECT 1 FROM auth.users"), "orphan sweep missing");
  assert(!sql.includes("analyze_usage_global_daily"), "the global counter must not be touched");
  assert(sql.includes("REVOKE ALL ON FUNCTION public.delete_user_analyze_usage(uuid) FROM PUBLIC;"));
  assert(sql.includes("REVOKE ALL ON FUNCTION public.delete_user_analyze_usage(uuid) FROM anon;"));
  assert(sql.includes("REVOKE ALL ON FUNCTION public.delete_user_analyze_usage(uuid) FROM authenticated;"));
  assert(sql.includes("GRANT EXECUTE ON FUNCTION public.delete_user_analyze_usage(uuid) TO service_role;"));
  assert(!/GRANT[^;]*TO\s+(anon|authenticated|PUBLIC)/i.test(sql), "browser roles must not get access");
});
