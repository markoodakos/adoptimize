-- Step 14 database hardening: findings F1–F3 of the step 13 security check, plus the
-- Security Advisor's search_path and SECURITY DEFINER warnings.
-- profiles, ad_accounts, campaigns and ai_analyses were created in the dashboard before
-- this repo had migrations. Every statement below is a REVOKE, GRANT or ALTER FUNCTION by
-- their owner, postgres. RLS policies, the usage and billing tables, and default
-- privileges are unchanged. No CREATE TABLE, so the ensure_rls event trigger does not fire.

-- F1: TRUNCATE ignores RLS and no browser role needs it; anon never writes.
REVOKE TRUNCATE ON TABLE
  public.profiles, public.ad_accounts, public.campaigns, public.ai_analyses
  FROM anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.profiles, public.ad_accounts, public.campaigns, public.ai_analyses
  FROM anon;

-- DDL-only privileges no API role uses.
REVOKE REFERENCES, TRIGGER, MAINTAIN ON TABLE
  public.profiles, public.ad_accounts, public.campaigns, public.ai_analyses
  FROM anon, authenticated;

-- F2: owners may change only their display fields. Revoking table-level UPDATE also
-- clears column-level UPDATE, so the column grant must come after it.
-- INSERT and DELETE go too: no policy allows them and the app never uses them.
-- Profiles are created by handle_new_user (definer) and removed by the auth.users
-- cascade (owner).
REVOKE INSERT, UPDATE, DELETE ON TABLE public.profiles FROM authenticated;
GRANT UPDATE (full_name, avatar_url) ON TABLE public.profiles TO authenticated;

-- F3: the unused tables become read-only for clients (rows still visible to owners via RLS).
REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.ad_accounts, public.campaigns, public.ai_analyses
  FROM authenticated;

-- Pin search_path. Both bodies only reference public.profiles (qualified) and
-- pg_catalog built-ins (now(), ->>), so pg_catalog is enough, as in our other functions.
ALTER FUNCTION public.handle_new_user() SET search_path = pg_catalog;
ALTER FUNCTION public.handle_updated_at() SET search_path = pg_catalog;

-- Trigger and event-trigger functions: nobody calls these directly. Postgres checks
-- EXECUTE only when a trigger is created, not when it fires, so both keep working.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
