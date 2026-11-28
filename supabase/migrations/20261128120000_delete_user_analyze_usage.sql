-- Account deletion: remove one user's Analyze usage rows.
-- The usage tables have no foreign key to auth.users and no service_role grants, so
-- deleting the auth user alone leaves these rows behind. The delete-account edge function
-- calls this before auth.admin.deleteUser. The global daily counter is never touched.

CREATE OR REPLACE FUNCTION public.delete_user_analyze_usage(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid user id' USING ERRCODE = '22023';
  END IF;

  -- Same lock as reserve_analyze_attempt, so a reservation in flight finishes first
  -- and cannot recreate this user's rows halfway through.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('adoptimize.analyze_usage.reservation'::text, 0)
  );

  DELETE FROM public.analyze_usage_user_daily
  WHERE user_id = p_user_id;

  DELETE FROM public.analyze_usage_user_cooldown
  WHERE user_id = p_user_id;

  -- Orphan sweep: rows whose auth user no longer exists, such as a reservation that
  -- landed between an earlier cleanup and that user's deletion.
  DELETE FROM public.analyze_usage_user_daily AS d
  WHERE NOT EXISTS (SELECT 1 FROM auth.users AS u WHERE u.id = d.user_id);

  DELETE FROM public.analyze_usage_user_cooldown AS c
  WHERE NOT EXISTS (SELECT 1 FROM auth.users AS u WHERE u.id = c.user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.delete_user_analyze_usage(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_user_analyze_usage(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.delete_user_analyze_usage(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user_analyze_usage(uuid) TO service_role;

COMMENT ON FUNCTION public.delete_user_analyze_usage(uuid) IS
  'Deletes one user''s Analyze usage rows (daily counts and cooldown) plus rows left by deleted users. Called by the delete-account edge function with a trusted user id. Never touches the global daily counter.';
