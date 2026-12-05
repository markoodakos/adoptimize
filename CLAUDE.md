# AdOptimize

Portfolio demo of an ad-optimization SaaS. Auth (Supabase) and AI analysis (OpenAI via the
`analyze-ad-account` edge function, with per-user and global usage limits) are real.
Billing is real Stripe in TEST MODE only (`billing` and `stripe-webhook` edge functions);
plans unlock nothing. Dashboard, campaign, analytics and notification figures are
hard-coded mock data.

Production: https://adoptimize.odako.dev

## Stack
Vite + React 18 + TypeScript, Tailwind + shadcn/ui, Recharts, React Router,
Supabase (Auth, Postgres, Edge Functions on Deno), OpenAI (`gpt-6-luna`),
Stripe test mode (`npm:stripe@23.2.0`, API `2026-11-18.endive`), Resend (custom SMTP for
Supabase Auth emails; template copies in `docs/email-templates/`), hosted on Vercel.

## Commands
```
npm install                # install (lockfile: package-lock.json)
npm run dev                # http://localhost:8080
npm run lint
npm test                   # vitest
npm run build
cd supabase/functions/analyze-ad-account && deno test --frozen --allow-read
cd supabase/functions/delete-account && deno test --frozen --allow-read
cd supabase/functions/billing && deno test --frozen --allow-read
cd supabase/functions/stripe-webhook && deno test --frozen --allow-read
```
Deno must be installed for the last four commands (20, 27, 27 and 21 tests pass as of the
last run).
`supabase/tests/analyze_usage_concurrency.ts` needs a disposable local Postgres and is not
part of the normal checks.

## Layout
- `src/pages` routes, `src/components/{landing,dashboard,layout,auth,billing,ui}`, `src/hooks`
- `src/lib/billing.ts` billing client helpers and copy (test-mode label, demo note)
- `src/integrations/supabase` client and generated types (do not hand-edit; regenerate with
  `supabase gen types typescript --linked --schema public`)
- `supabase/functions/{analyze-ad-account,delete-account,billing,stripe-webhook}` edge
  functions; `supabase/migrations` usage-limit, account-deletion and billing SQL

## Rules
- npm only. No bun, yarn or pnpm; keep `package-lock.json` as the only lockfile.
- Never run `supabase config push`.
- Work on a branch. Never commit, push or merge without the owner's go-ahead.
- Don't touch `supabase/functions`, `supabase/migrations`, auth settings, RLS or `.env`
  files unless the task explicitly says so.
- No real brands as client accounts, no invented testimonials.
- README must match the code.
- Record decisions in `docs/DECISIONS.md`.

## Stripe (test mode)
- Never use or accept live keys; the functions refuse `sk_live_`/`rk_live_`.
- Secrets (Supabase Dashboard → Edge Functions → Secrets, typed by the owner):
  `STRIPE_SECRET_KEY` (restricted `rk_test_` key), `STRIPE_PRICE_PRO`,
  `STRIPE_PRICE_AGENCY`, `STRIPE_WEBHOOK_SECRET`. Never ask for their values in chat.
- The browser sends only a plan key; price ids, amounts and return URLs stay server-side.
- `stripe-webhook` has `verify_jwt = false` on purpose (Stripe signature instead); the
  other functions keep `verify_jwt = true`.
- Don't delete test customers in the Stripe Dashboard. The `billing` function creates
  customers with an idempotency key per user, so for up to 24 hours Stripe would hand back
  the deleted customer and that user's checkout fails. Delete through Settings → Danger
  Zone instead.
- Deploy order: migration before `delete-account` (it reads `billing_customers`).
