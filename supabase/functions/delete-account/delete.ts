// Self-serve account deletion. The user id comes only from the verified access token;
// the request body is never read. Order: Stripe test-mode customer, then Analyze usage
// rows, then the auth user (which cascades to profiles and the billing tables). Auth and CORS helpers are copied from
// analyze-ad-account on purpose, so that live function stays untouched.

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const MAX_BEARER_CHARS = 8192;
export const PURGE_USAGE_RPC = "delete_user_analyze_usage";

export type AuthResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "unauthorized" | "unavailable" };

export interface DeleteDeps {
  authenticate(token: string): Promise<AuthResult>;
  ensureConfigured(): void;
  // Deletes the user's Stripe test-mode customer, if one was stored. Resolves when there
  // is none or it is already gone. Throws StripeCleanupError on any other failure.
  deleteStripeCustomer(userId: string): Promise<void>;
  // Removes the user's Analyze usage rows. Throws PurgeError on failure.
  purgeUsage(userId: string): Promise<void>;
  // Deletes the auth user (cascading to profiles and the tables below it).
  // Resolves when the user is gone, including when it was already gone.
  deleteUser(userId: string): Promise<void>;
}

export interface DeleteRuntimeConfig {
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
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

export interface PurgeClient {
  rpc(
    fn: string,
    args: { p_user_id: string },
  ): Promise<{ error: unknown }>;
}

export interface PurgeEnv {
  supabaseUrl: string;
  serviceRoleKey: string;
  createPurgeClient: (url: string, key: string) => PurgeClient;
}

export interface StripeCleanupEnv {
  stripeSecretKey: string;
  // The stored Stripe customer id for this user, or null. Throws on a lookup failure.
  findCustomer(userId: string): Promise<string | null>;
  // Deletes the customer in Stripe (which cancels its subscriptions immediately).
  deleteCustomer(customerId: string): Promise<void>;
}

export interface AdminClient {
  auth: {
    admin: {
      deleteUser(id: string): Promise<{ error: unknown }>;
    };
  };
}

export interface DeleteUserEnv {
  supabaseUrl: string;
  serviceRoleKey: string;
  createAdminClient: (url: string, key: string) => AdminClient;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ConfigError extends Error {
  constructor() {
    super("configuration_unavailable");
    this.name = "ConfigError";
  }
}

export class PurgeError extends Error {
  constructor() {
    super("usage_purge_failed");
    this.name = "PurgeError";
  }
}

export class StripeCleanupError extends Error {
  constructor() {
    super("stripe_cleanup_failed");
    this.name = "StripeCleanupError";
  }
}

export class DeleteUserError extends Error {
  constructor() {
    super("delete_user_failed");
    this.name = "DeleteUserError";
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

export function assertDeleteConfig(env: DeleteRuntimeConfig): void {
  const required = [env.supabaseUrl, env.anonKey, env.serviceRoleKey];
  if (required.some((value) => value.trim().length === 0)) {
    throw new ConfigError();
  }
}

function classifyAuthFailure(error: unknown): "unauthorized" | "unavailable" {
  if (!isRecord(error)) return "unavailable";
  const name = typeof error.name === "string" ? error.name : "";
  const status = typeof error.status === "number" && Number.isFinite(error.status)
    ? error.status
    : undefined;

  // AuthRetryableFetchError covers transport failures (status 0) and HTTP 502/503/504.
  // Auth API 5xx responses, including HTTP 500, are service failures rather than bad credentials.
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

export async function purgeAnalyzeUsage(userId: string, env: PurgeEnv): Promise<void> {
  const supabaseUrl = env.supabaseUrl.trim();
  const serviceRoleKey = env.serviceRoleKey.trim();
  if (!supabaseUrl || !serviceRoleKey || !UUID_PATTERN.test(userId)) {
    throw new PurgeError();
  }

  let result: { error: unknown };
  try {
    const client = env.createPurgeClient(supabaseUrl, serviceRoleKey);
    result = await client.rpc(PURGE_USAGE_RPC, { p_user_id: userId });
  } catch {
    throw new PurgeError();
  }
  if (result.error) throw new PurgeError();
}

// Test mode only: a live key is never used, even for deletion.
export function isTestSecretKey(key: string): boolean {
  return /^(sk|rk)_test_[A-Za-z0-9]+$/.test(key);
}

// Stripe answers 404 / resource_missing for a customer that is already deleted.
export function isMissingStripeResource(error: unknown): boolean {
  if (!isRecord(error)) return false;
  return error.statusCode === 404 || error.code === "resource_missing";
}

export async function deleteStripeCustomer(userId: string, env: StripeCleanupEnv): Promise<void> {
  if (!UUID_PATTERN.test(userId)) throw new StripeCleanupError();

  let customerId: string | null;
  try {
    customerId = await env.findCustomer(userId);
  } catch {
    throw new StripeCleanupError();
  }
  // Never subscribed: nothing in Stripe, and no Stripe key is needed.
  if (customerId === null) return;
  if (!/^cus_[A-Za-z0-9]+$/.test(customerId)) throw new StripeCleanupError();
  // A stored customer but no usable test key: stop, so the account stays and a retry works.
  if (!isTestSecretKey(env.stripeSecretKey.trim())) throw new StripeCleanupError();

  try {
    await env.deleteCustomer(customerId);
  } catch (error) {
    if (isMissingStripeResource(error)) return;
    throw new StripeCleanupError();
  }
}

// A user that no longer exists means a parallel request already deleted it.
function isUserNotFound(error: unknown): boolean {
  if (!isRecord(error)) return false;
  return error.status === 404 || error.code === "user_not_found";
}

export async function deleteAuthUser(userId: string, env: DeleteUserEnv): Promise<void> {
  const supabaseUrl = env.supabaseUrl.trim();
  const serviceRoleKey = env.serviceRoleKey.trim();
  if (!supabaseUrl || !serviceRoleKey || !UUID_PATTERN.test(userId)) {
    throw new DeleteUserError();
  }

  let result: { error: unknown };
  try {
    const client = env.createAdminClient(supabaseUrl, serviceRoleKey);
    result = await client.auth.admin.deleteUser(userId);
  } catch {
    throw new DeleteUserError();
  }
  if (result.error && !isUserNotFound(result.error)) throw new DeleteUserError();
}

export async function handleDeleteRequest(
  req: Request,
  deps: DeleteDeps,
): Promise<Response> {
  try {
    if (req.method === "OPTIONS") {
      return new Response("ok", { status: 200, headers: CORS_HEADERS });
    }
    if (req.method !== "POST") {
      return jsonResponse(
        405,
        { success: false, error: "method_not_allowed" },
        { Allow: "POST, OPTIONS" },
      );
    }

    const token = readBearerToken(req);
    if (!token) return jsonResponse(401, { success: false, error: "unauthorized" });

    const auth = await deps.authenticate(token);
    if (!auth.ok) {
      if (auth.reason === "unavailable") {
        return jsonResponse(503, { success: false, error: "deletion_unavailable" });
      }
      return jsonResponse(401, { success: false, error: "unauthorized" });
    }

    deps.ensureConfigured();
    // Stripe first, then usage rows, then the auth user: if any step fails, the account
    // is intact and a retry is safe (an already-deleted customer counts as done). The
    // auth user goes last because its cascade removes the stored Stripe customer id.
    await deps.deleteStripeCustomer(auth.userId);
    await deps.purgeUsage(auth.userId);
    await deps.deleteUser(auth.userId);
    return jsonResponse(200, { success: true });
  } catch {
    // ConfigError, StripeCleanupError, PurgeError, DeleteUserError and anything
    // unexpected: no details out.
    return jsonResponse(503, { success: false, error: "deletion_unavailable" });
  }
}
