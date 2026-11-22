# Decisions

- 2026-11-18 — npm is the only package manager; package-lock.json kept, bun lockfiles removed.
- 2026-11-18 — README describes only what exists in the code; demo data is labelled as demo data.
- 2026-11-19 — Demo accounts use invented brand names; no real brands.
- 2026-11-19 — Testimonials removed; no invented social proof on the landing page.
- 2026-11-19 — Dashboard shows a "Demo data" notice; unused hardcoded AI insights panel removed (the real result shows in the Analyze modal).
- 2026-11-19 — Landing and pricing pages show no invented stats, ratings or customer counts.
- 2026-11-19 — Added http://localhost:8080/\*\* to Supabase Auth redirect URLs for local Google login; Site URL unchanged.
- 2026-11-19 — Landing copy describes only working features; integrations and billing are marked as coming soon / preview.
- 2026-11-19 — Target audience: SaaS founders and businesses. After refinement: guest demo, try-it AI, design polish, case study. Claude hooks moved to optional.
- 2026-11-20 — Removed the two Lovable URLs from Supabase Auth redirect URLs; Lovable no longer used.
- 2026-11-20 — CI (GitHub Actions) on every PR and push to main: ESLint, TypeScript check, Vitest, Vite build, and Deno tests for analyze-ad-account. ESLint ignores dist/. No secrets in CI.
- 2026-11-21 — Reset-password page uses AuthLayout, shows an invalid/expired-link message before the form, and goes to the dashboard with a "Password updated" toast after saving.
- 2026-11-21 — Sidebar avatar uses the shadcn Avatar: profile photo when it loads, initials otherwise (no broken image).
- 2026-11-21 — Step 4 hygiene: removed Lovable leftovers (Index.tsx, NotFound.tsx, plan file, lovable-tagger) and unused assets; mock data in one module (src/data/mockData.ts); LF line endings via .gitattributes; removed unused @tailwindcss/typography (replaces branch fix/tailwind-dependency-security); pricing features aligned between /pricing and the landing preview.
- 2026-11-21 — Step 5 deps: Dependabot weekly for npm (minor+patch grouped, majors ignored — majors are deliberate steps) and GitHub Actions (one group), no Deno entry; CI on Node 24.x with checkout/setup-node v7, no `engines` field; audit fixes and in-range updates applied, unused zod, @hookform/resolvers, rollup and @swc/core removed, @types/node 24; @vitejs/plugin-react replaces plugin-react-swc; react-router 7 deferred (2 moderate advisories remain, client-side app with internal-only navigation); supersedes Dependabot PR #4.
- 2026-11-21 — Step 6 guest demo (frontend only): signed-out visitors can use /dashboard, /ad-accounts, /campaigns and /analytics with demo data ("View demo" in hero and navbar); /settings still requires sign-in. Analyze as a guest opens a sign-in prompt and makes no Supabase or edge-function call (the function already rejects the anon key with 401). Sign-in returns via ?next= (known routes only); Google keeps redirectTo=/dashboard and forwards from a 10-minute sessionStorage entry, so no Auth redirect-URL change. /ad-accounts sends sign-in to /dashboard until step 7 wires real analysis there. useSession added; useAuth builds on it.
