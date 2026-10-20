-- Reproducible checks for Analyze usage storage.
-- Requires the migration and Supabase roles on a disposable local database.
-- Run as a superuser. Data changes roll back.
--
--   psql "postgresql://postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 \
--     -f supabase/tests/analyze_usage_reservation.sql
--
-- Cross-connection quota races are covered by supabase/tests/analyze_usage_concurrency.ts.

BEGIN;

DO $$
DECLARE
  v_proc oid := 'public.reserve_analyze_attempt(uuid)'::regprocedure;
  v_config text[];
  v_table regclass;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = v_proc
      AND prosecdef
      AND pronargs = 1
      AND proargtypes[0] = 'uuid'::regtype
  ) THEN
    RAISE EXCEPTION 'reserve_analyze_attempt must be security definer with one uuid argument';
  END IF;

  SELECT proconfig INTO v_config FROM pg_proc WHERE oid = v_proc;
  IF NOT ('search_path=pg_catalog' = ANY (v_config)) THEN
    RAISE EXCEPTION 'search_path is not fixed to pg_catalog: %', v_config;
  END IF;

  IF has_function_privilege('public', v_proc, 'EXECUTE')
     OR has_function_privilege('anon', v_proc, 'EXECUTE')
     OR has_function_privilege('authenticated', v_proc, 'EXECUTE') THEN
    RAISE EXCEPTION 'browser or PUBLIC roles can execute reserve_analyze_attempt';
  END IF;

  IF NOT has_function_privilege('service_role', v_proc, 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role cannot execute reserve_analyze_attempt';
  END IF;

  FOREACH v_table IN ARRAY ARRAY[
    'public.analyze_usage_user_daily'::regclass,
    'public.analyze_usage_global_daily'::regclass,
    'public.analyze_usage_user_cooldown'::regclass
  ]
  LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = v_table) THEN
      RAISE EXCEPTION '% does not have RLS enabled', v_table;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policy
      WHERE polrelid = v_table
        AND polpermissive = false
        AND polcmd = '*'
    ) THEN
      RAISE EXCEPTION '% is missing a restrictive deny policy', v_table;
    END IF;

    IF has_table_privilege('anon', v_table, 'SELECT')
       OR has_table_privilege('anon', v_table, 'INSERT')
       OR has_table_privilege('anon', v_table, 'UPDATE')
       OR has_table_privilege('anon', v_table, 'DELETE')
       OR has_table_privilege('anon', v_table, 'TRUNCATE')
       OR has_table_privilege('authenticated', v_table, 'SELECT')
       OR has_table_privilege('authenticated', v_table, 'INSERT')
       OR has_table_privilege('authenticated', v_table, 'UPDATE')
       OR has_table_privilege('authenticated', v_table, 'DELETE')
       OR has_table_privilege('authenticated', v_table, 'TRUNCATE')
       OR has_table_privilege('public', v_table, 'SELECT')
       OR has_table_privilege('public', v_table, 'INSERT')
       OR has_table_privilege('public', v_table, 'UPDATE')
       OR has_table_privilege('public', v_table, 'DELETE')
       OR has_table_privilege('service_role', v_table, 'INSERT')
       OR has_table_privilege('service_role', v_table, 'UPDATE')
       OR has_table_privilege('service_role', v_table, 'DELETE')
       OR has_table_privilege('service_role', v_table, 'TRUNCATE') THEN
      RAISE EXCEPTION '% is writable or readable by an ordinary client role', v_table;
    END IF;
  END LOOP;
END $$;

SAVEPOINT anon_checks;

SET LOCAL ROLE anon;

DO $$
BEGIN
  PERFORM public.reserve_analyze_attempt('00000000-0000-4000-8000-000000000099'::uuid);
  RAISE EXCEPTION 'anon executed reserve_analyze_attempt';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

DO $$
BEGIN
  PERFORM 1 FROM public.analyze_usage_user_daily;
  RAISE EXCEPTION 'anon read analyze_usage_user_daily';
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;

ROLLBACK TO SAVEPOINT anon_checks;

DO $$
DECLARE
  v_user uuid := '00000000-0000-4000-8000-0000000000a1';
  v_other uuid := '00000000-0000-4000-8000-0000000000a2';
  v_result jsonb;
  v_count integer;
  v_day date := (pg_catalog.clock_timestamp() AT TIME ZONE 'utc')::date;
BEGIN
  EXECUTE 'SET LOCAL ROLE service_role';
  SELECT public.reserve_analyze_attempt(v_user) INTO v_result;
  IF v_result <> '{"allowed": true}'::jsonb THEN
    RAISE EXCEPTION 'first reservation was not allowed: %', v_result;
  END IF;

  SELECT public.reserve_analyze_attempt(v_user) INTO v_result;
  IF v_result->>'allowed' <> 'false' OR v_result->>'reason' <> 'cooldown' THEN
    RAISE EXCEPTION 'second immediate reservation was not a cooldown: %', v_result;
  END IF;
  IF COALESCE((v_result->>'retry_after_seconds')::integer, 0) < 1 THEN
    RAISE EXCEPTION 'cooldown did not return retry_after_seconds: %', v_result;
  END IF;

  RESET ROLE;
  SELECT attempt_count INTO v_count
  FROM public.analyze_usage_user_daily
  WHERE user_id = v_user AND usage_date = v_day;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'cooldown rejection changed the user counter: %', v_count;
  END IF;

  FOR v_count IN 2..5 LOOP
    UPDATE public.analyze_usage_user_cooldown
    SET last_reserved_at = pg_catalog.clock_timestamp() - interval '2 minutes'
    WHERE user_id = v_user;
    EXECUTE 'SET LOCAL ROLE service_role';
    SELECT public.reserve_analyze_attempt(v_user) INTO v_result;
    IF v_result <> '{"allowed": true}'::jsonb THEN
      RAISE EXCEPTION 'reservation % was not allowed: %', v_count, v_result;
    END IF;
    RESET ROLE;
  END LOOP;

  UPDATE public.analyze_usage_user_cooldown
  SET last_reserved_at = pg_catalog.clock_timestamp() - interval '2 minutes'
  WHERE user_id = v_user;
  EXECUTE 'SET LOCAL ROLE service_role';
  SELECT public.reserve_analyze_attempt(v_user) INTO v_result;
  RESET ROLE;
  IF v_result->>'reason' <> 'user_daily_limit' THEN
    RAISE EXCEPTION 'sixth reservation was not the daily user limit: %', v_result;
  END IF;

  SELECT attempt_count INTO v_count
  FROM public.analyze_usage_user_daily
  WHERE user_id = v_user AND usage_date = v_day;
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'user daily counter is %, expected 5', v_count;
  END IF;

  UPDATE public.analyze_usage_global_daily
  SET attempt_count = 50
  WHERE usage_date = v_day;
  EXECUTE 'SET LOCAL ROLE service_role';
  SELECT public.reserve_analyze_attempt(v_other) INTO v_result;
  RESET ROLE;
  IF v_result->>'reason' <> 'global_daily_limit' THEN
    RAISE EXCEPTION 'global limit was not enforced: %', v_result;
  END IF;

  SELECT attempt_count INTO v_count
  FROM public.analyze_usage_global_daily
  WHERE usage_date = v_day;
  IF v_count <> 50 THEN
    RAISE EXCEPTION 'rejected global reservation changed the counter: %', v_count;
  END IF;
END $$;

ROLLBACK;
