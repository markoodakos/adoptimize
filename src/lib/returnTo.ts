// Where to send a user after sign-in. Only known routes are accepted, so a
// crafted `?next=` can never redirect off-site.

export const DEFAULT_AFTER_SIGN_IN = "/dashboard";

const APP_ROUTES: readonly string[] = [
  "/dashboard",
  "/ad-accounts",
  "/campaigns",
  "/analytics",
  "/settings",
  // Public, but listed so "sign up, then come back to pick a plan" works.
  "/pricing",
];

const OAUTH_RETURN_KEY = "adoptimize-return-to";
export const OAUTH_RETURN_TTL_MS = 10 * 60 * 1000;

export function safeNext(value: string | null | undefined): string {
  return value && APP_ROUTES.includes(value) ? value : DEFAULT_AFTER_SIGN_IN;
}

export function signInPath(next: string, base: "/login" | "/signup" = "/login"): string {
  return `${base}?next=${encodeURIComponent(safeNext(next))}`;
}

// The email-signup confirmation link opens /login?next=... in a new tab (on the
// Supabase allow-list via /**); LoginPage forwards a signed-in user to next.
export function emailConfirmRedirect(next: string, origin: string = window.location.origin): string {
  return origin + signInPath(next);
}

// Google OAuth always redirects to /dashboard (already on the Supabase allow-list),
// so the page to return to is kept in this tab's sessionStorage for a short time.
export function saveOAuthReturn(next: string, now: number = Date.now()): void {
  try {
    sessionStorage.setItem(OAUTH_RETURN_KEY, JSON.stringify({ path: safeNext(next), at: now }));
  } catch {
    // Storage can be unavailable (private mode); sign-in still lands on /dashboard.
  }
}

export function peekOAuthReturn(now: number = Date.now()): string | null {
  try {
    const raw = sessionStorage.getItem(OAUTH_RETURN_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { path, at } = parsed as { path?: unknown; at?: unknown };
    if (typeof path !== "string" || !APP_ROUTES.includes(path)) return null;
    if (typeof at !== "number" || now - at < 0 || now - at > OAUTH_RETURN_TTL_MS) return null;
    return path;
  } catch {
    return null;
  }
}

export function clearOAuthReturn(): void {
  try {
    sessionStorage.removeItem(OAUTH_RETURN_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
