-- Atomic Analyze usage reservation.
-- Limits and the clock live in this function. Callers supply only a user id.
-- Browser roles cannot read, write, or execute the reservation.

CREATE TABLE public.analyze_usage_user_daily (
  user_id uuid NOT NULL,
  usage_date date NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0,
  CONSTRAINT analyze_usage_user_daily_pkey PRIMARY KEY (user_id, usage_date),
  CONSTRAINT analyze_usage_user_daily_count_check CHECK (attempt_count >= 0)
);

CREATE TABLE public.analyze_usage_global_daily (
  usage_date date NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0,
  CONSTRAINT analyze_usage_global_daily_pkey PRIMARY KEY (usage_date),
  CONSTRAINT analyze_usage_global_daily_count_check CHECK (attempt_count >= 0)
);

CREATE TABLE public.analyze_usage_user_cooldown (
  user_id uuid NOT NULL,
  last_reserved_at timestamptz,
  CONSTRAINT analyze_usage_user_cooldown_pkey PRIMARY KEY (user_id)
);

ALTER TABLE public.analyze_usage_user_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analyze_usage_global_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analyze_usage_user_cooldown ENABLE ROW LEVEL SECURITY;

-- Restrictive policies keep a later permissive policy from opening these tables
-- to browser roles. The table owner still bypasses RLS, which the definer function needs.
CREATE POLICY analyze_usage_user_daily_no_client
  ON public.analyze_usage_user_daily
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

CREATE POLICY analyze_usage_global_daily_no_client
  ON public.analyze_usage_global_daily
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

CREATE POLICY analyze_usage_user_cooldown_no_client
  ON public.analyze_usage_user_cooldown
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

REVOKE ALL ON TABLE public.analyze_usage_user_daily FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.analyze_usage_global_daily FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.analyze_usage_user_cooldown FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reserve_analyze_attempt(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_now timestamptz;
  v_day date;
  v_user_limit constant integer := 5;
  v_global_limit constant integer := 50;
  v_cooldown constant interval := interval '60 seconds';
  v_user_count integer;
  v_global_count integer;
  v_last_reserved timestamptz;
  v_retry integer;
  v_next_midnight timestamptz;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid user id' USING ERRCODE = '22023';
  END IF;

  -- One transaction-scoped lock serializes reservations, including the first
  -- insert for a user or UTC day when no counter row exists yet.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('adoptimize.analyze_usage.reservation'::text, 0)
  );

  -- Capture time only after the lock so waiting requests share one serialized clock.
  v_now := pg_catalog.clock_timestamp();
  v_day := (v_now AT TIME ZONE 'utc')::date;

  INSERT INTO public.analyze_usage_global_daily (usage_date, attempt_count)
  VALUES (v_day, 0)
  ON CONFLICT (usage_date) DO NOTHING;

  INSERT INTO public.analyze_usage_user_daily (user_id, usage_date, attempt_count)
  VALUES (p_user_id, v_day, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  INSERT INTO public.analyze_usage_user_cooldown (user_id, last_reserved_at)
  VALUES (p_user_id, NULL)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT attempt_count
    INTO v_global_count
  FROM public.analyze_usage_global_daily
  WHERE usage_date = v_day
  FOR UPDATE;

  SELECT attempt_count
    INTO v_user_count
  FROM public.analyze_usage_user_daily
  WHERE user_id = p_user_id
    AND usage_date = v_day
  FOR UPDATE;

  SELECT last_reserved_at
    INTO v_last_reserved
  FROM public.analyze_usage_user_cooldown
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF v_global_count IS NULL OR v_user_count IS NULL THEN
    RAISE EXCEPTION 'usage counters unavailable' USING ERRCODE = '55000';
  END IF;

  v_next_midnight := ((v_day + 1)::timestamp) AT TIME ZONE 'utc';
  v_retry := pg_catalog.ceil(
    pg_catalog.date_part('epoch', v_next_midnight - v_now)
  )::integer;
  IF v_retry < 1 THEN
    v_retry := 1;
  END IF;

  IF v_user_count >= v_user_limit THEN
    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', 'user_daily_limit',
      'retry_after_seconds', v_retry
    );
  END IF;

  IF v_global_count >= v_global_limit THEN
    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', 'global_daily_limit',
      'retry_after_seconds', v_retry
    );
  END IF;

  IF v_last_reserved IS NOT NULL AND v_now < v_last_reserved + v_cooldown THEN
    v_retry := pg_catalog.ceil(
      pg_catalog.date_part('epoch', (v_last_reserved + v_cooldown) - v_now)
    )::integer;
    IF v_retry < 1 THEN
      v_retry := 1;
    END IF;
    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', 'cooldown',
      'retry_after_seconds', v_retry
    );
  END IF;

  UPDATE public.analyze_usage_user_daily
  SET attempt_count = attempt_count + 1
  WHERE user_id = p_user_id
    AND usage_date = v_day;

  UPDATE public.analyze_usage_global_daily
  SET attempt_count = attempt_count + 1
  WHERE usage_date = v_day;

  UPDATE public.analyze_usage_user_cooldown
  SET last_reserved_at = v_now
  WHERE user_id = p_user_id;

  RETURN pg_catalog.jsonb_build_object('allowed', true);
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_analyze_attempt(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reserve_analyze_attempt(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.reserve_analyze_attempt(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_analyze_attempt(uuid) TO service_role;

COMMENT ON FUNCTION public.reserve_analyze_attempt(uuid) IS
  'Reserves one Analyze attempt for a trusted backend-supplied user id. Daily limits, cooldown, and the clock are fixed inside the function.';
