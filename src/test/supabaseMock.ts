// Shared pieces for tests that mock "@/integrations/supabase/client".
// Each test file still declares its own vi.mock (it must be hoisted per file).

export const USER_ID = "11111111-1111-4111-8111-111111111111";

export const noSession = { data: { session: null }, error: null };

export const userSession = (metadata: Record<string, unknown> = {}, email = "pat@example.com") => ({
  data: {
    session: {
      access_token: "user-access-token",
      user: { id: USER_ID, email, user_metadata: metadata },
    },
  },
  error: null,
});

export const subscription = () => ({ data: { subscription: { unsubscribe: () => {} } } });

// supabase.from("profiles").select("*").eq("id", ...).maybeSingle()
export const profilesQuery = (profile: Record<string, unknown> | null) => () => ({
  select: () => ({
    eq: () => ({
      maybeSingle: () => Promise.resolve({ data: profile, error: null }),
    }),
  }),
});

// supabase.from("billing_subscriptions").select(...).eq("user_id", ...).order(...)
export const billingSubscriptionsQuery =
  (rows: Record<string, unknown>[] | (() => Record<string, unknown>[]), error: unknown = null) => () => ({
    select: () => ({
      eq: () => ({
        order: () =>
          Promise.resolve({ data: error ? null : typeof rows === "function" ? rows() : rows, error }),
      }),
    }),
  });
