# AdOptimize

Portfolio demo of an ad-optimization SaaS. Auth (Supabase) and AI analysis (OpenAI via the
`analyze-ad-account` edge function, with per-user and global usage limits) are real.
Dashboard, campaign, analytics and notification figures are hard-coded mock data.

## Stack
Vite + React 18 + TypeScript, Tailwind + shadcn/ui, Recharts, React Router,
Supabase (Auth, Postgres, Edge Functions on Deno), OpenAI (`gpt-5-mini`), hosted on Vercel.

## Commands
```
npm install                # install (lockfile: package-lock.json)
npm run dev                # http://localhost:8080
npm run lint
npm test                   # vitest
npm run build
cd supabase/functions/analyze-ad-account && deno test --frozen --allow-read
cd supabase/functions/delete-account && deno test --frozen --allow-read
```
Deno must be installed for the last two commands (20 and 22 tests pass as of the last run).
`supabase/tests/analyze_usage_concurrency.ts` needs a disposable local Postgres and is not
part of the normal checks.

## Layout
- `src/pages` routes, `src/components/{landing,dashboard,layout,auth,ui}`, `src/hooks`
- `src/integrations/supabase` client and generated types (do not hand-edit)
- `supabase/functions/analyze-ad-account` and `supabase/functions/delete-account` edge
  functions; `supabase/migrations` usage-limit and account-deletion SQL
- `e2e/` Playwright setup (no specs yet)

## Rules
- npm only. No bun, yarn or pnpm; keep `package-lock.json` as the only lockfile.
- Work on a branch. Never commit, push or merge without the owner's go-ahead.
- Don't touch `supabase/functions`, `supabase/migrations`, auth settings, RLS or `.env`
  files unless the task explicitly says so.
- No real brands as client accounts, no invented testimonials.
- README must match the code.
- Record decisions in `docs/DECISIONS.md`.
