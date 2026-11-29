-- Stripe test-mode billing (scope B). Plans unlock nothing; this only records them.
-- billing_customers maps one auth user to one Stripe customer and is server-only.
-- billing_subscriptions mirrors each Stripe subscription, written only by the
-- stripe-webhook edge function (service role). A signed-in user can read their own rows.
-- One row per subscription, not per user, so a late event about an old subscription
-- can never overwrite a newer one.

CREATE TABLE public.billing_customers (
  user_id uuid NOT NULL,
  stripe_customer_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT billing_customers_pkey PRIMARY KEY (user_id),
  CONSTRAINT billing_customers_user_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users (id) ON DELETE CASCADE,
  CONSTRAINT billing_customers_stripe_customer_id_key UNIQUE (stripe_customer_id),
  CONSTRAINT billing_customers_stripe_customer_id_check
    CHECK (stripe_customer_id LIKE 'cus\_%')
);

CREATE TABLE public.billing_subscriptions (
  stripe_subscription_id text NOT NULL,
  user_id uuid NOT NULL,
  stripe_customer_id text NOT NULL,
  plan text,
  price_id text,
  status text NOT NULL,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  cancel_at timestamptz,
  current_period_end timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT billing_subscriptions_pkey PRIMARY KEY (stripe_subscription_id),
  CONSTRAINT billing_subscriptions_user_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users (id) ON DELETE CASCADE,
  CONSTRAINT billing_subscriptions_id_check
    CHECK (stripe_subscription_id LIKE 'sub\_%'),
  CONSTRAINT billing_subscriptions_customer_check
    CHECK (stripe_customer_id LIKE 'cus\_%'),
  CONSTRAINT billing_subscriptions_plan_check
    CHECK (plan IS NULL OR plan IN ('pro', 'agency')),
  CONSTRAINT billing_subscriptions_status_check
    CHECK (status IN (
      'incomplete', 'incomplete_expired', 'trialing', 'active',
      'past_due', 'canceled', 'unpaid', 'paused'
    ))
);

CREATE INDEX billing_subscriptions_user_id_idx
  ON public.billing_subscriptions (user_id);

ALTER TABLE public.billing_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_subscriptions ENABLE ROW LEVEL SECURITY;

-- Restrictive, like the usage tables: a later permissive policy cannot open this table.
CREATE POLICY billing_customers_no_client
  ON public.billing_customers
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- Owners may read their own subscriptions. There is no write policy for any client role.
CREATE POLICY billing_subscriptions_owner_select
  ON public.billing_subscriptions
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- The project's default privileges grant ALL on new public tables to anon and
-- authenticated, so revoke explicitly and grant back only what is needed.
REVOKE ALL ON TABLE public.billing_customers FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.billing_subscriptions FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE public.billing_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.billing_customers TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.billing_subscriptions TO service_role;

COMMENT ON TABLE public.billing_customers IS
  'One Stripe test-mode customer per auth user. Written by the billing edge function; read by billing, stripe-webhook and delete-account. No client access.';
COMMENT ON TABLE public.billing_subscriptions IS
  'Stripe test-mode subscriptions, refreshed from Stripe by the stripe-webhook edge function. Owners can read their own rows. Plans do not change any limits.';
