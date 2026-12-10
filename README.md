# AdOptimize — AI-Powered Ad Optimization SaaS

> AI-powered insights for Facebook, Instagram and YouTube
> ads in one clean, conversion-focused dashboard —
> demo data, real AI analysis.

![AdOptimize Dashboard](public/images/screen-dashboard.png)

---

## 🚀 Live Demo

🔗 [adoptimize.odako.dev](https://adoptimize.odako.dev/)

---

## 📌 What is AdOptimize?

AdOptimize is a full-stack SaaS application built 
for digital marketing agencies and performance 
marketers who manage ad campaigns across multiple 
platforms.

AdOptimize shows Facebook, Instagram and YouTube ad
accounts in a single, clean dashboard. The accounts
and figures are demo data (no ad platform is
connected); the AI analysis is real and delivers
actionable recommendations for every ad account.

---

## ✨ Key Features

- **Guest Demo** — "View demo" on the landing page opens
  the dashboard, ad accounts, campaigns and analytics
  without an account (demo data); AI analysis needs sign-in
- **Try-it AI Analysis** — Click "Analyze" on any ad
  account (Overview or Ad Accounts page) to open its demo
  numbers (spend, impressions, clicks, conversions), edit
  them, and run a real GPT analysis on the edited numbers.
  Running it needs sign-in and counts toward the daily
  limits; edits stay in the browser tab and are never saved
- **Multi-Platform Dashboard** — Facebook, Instagram 
  and YouTube ad accounts in one unified view (demo data)
- **Analytics** — Impressions, CTR, conversions and
  spend charts (demo data)
- **Campaign Overview** — Full campaign overview 
  with platform, budget, spend and status tracking (demo data)
- **Secure Authentication** — Email/password and 
  Google OAuth via Supabase Auth
- **Self-Serve Account Deletion** — Settings → Danger Zone
  → Delete account (type DELETE to confirm) deletes the
  Stripe test customer (if any), then the account,
  profile, AI usage counts and billing records through
  the `delete-account` edge function
- **Dark Only** — Every page uses one dark look; there is
  no theme setting
- **Notifications Panel** — Alerts list with
  mark-as-read functionality (demo data)
- **Pricing Plans** — Three-tier pricing (Starter,
  Pro, Agency) with a monthly/annual toggle
- **Stripe Test-Mode Billing** — Pro and Agency (monthly)
  open Stripe's hosted Checkout in test mode (card
  4242 4242 4242 4242; no real charges). Settings →
  Billing shows the plan and opens the Stripe Customer
  Portal to switch or cancel. Plans unlock nothing: every
  account gets 5 AI analyses a day. Annual prices are
  shown but can't be bought
- **Responsive Design** — Optimized for desktop, 
  tablet and mobile

---

## 🛠 Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| React + TypeScript | UI framework |
| Vite | Build tool |
| Tailwind CSS | Styling |
| shadcn/ui | Component library |
| Recharts | Data visualization |
| React Router | Client-side routing |
| Lucide React | Icon library |

### Backend & Infrastructure
| Technology | Purpose |
|---|---|
| Supabase | Database, Auth, Edge Functions |
| PostgreSQL | Primary database |
| Row Level Security | Data access control |
| Supabase Edge Functions | Serverless API layer |
| Deno | Edge Function runtime |

### AI & APIs
| Technology | Purpose |
|---|---|
| OpenAI GPT-6 Luna | Ad analysis engine |
| OpenAI Chat Completions API | AI recommendations |
| Stripe (test mode) | Hosted Checkout, Customer Portal, webhooks |
| Resend (custom SMTP) | Sign-up confirmation and password-reset emails |

### Deployment
| Technology | Purpose |
|---|---|
| Vercel | Frontend hosting |
| Supabase Cloud | Backend hosting |
| GitHub | Version control |

---

## 🏗 Architecture
```
┌─────────────────────────────────────┐
│           React Frontend            │
│         (Vite + TypeScript)         │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│         Supabase Platform           │
│                                     │
│  ┌─────────┐  ┌──────────────────┐  │
│  │  Auth   │  │   PostgreSQL DB  │  │
│  │ (email  │  │   (tables +      │  │
│  │ + OAuth)│  │      RLS)        │  │
│  └─────────┘  └──────────────────┘  │
│                                     │
│  ┌──────────────────────────────┐   │
│  │      Edge Functions          │   │
│  │  analyze-ad-account          │   │
│  │  (Deno + OpenAI API)         │   │
│  │  delete-account              │   │
│  │  (self-serve deletion)       │   │
│  │  billing                     │   │
│  │  (Checkout + Portal links)   │   │
│  │  stripe-webhook              │   │
│  │  (plan status from Stripe)   │   │
│  └──────────────────────────────┘   │
└─────────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  OpenAI API (GPT-6 Luna)            │
│  Stripe (test mode)                 │
└─────────────────────────────────────┘
```

---

## 📁 Project Structure
```
adoptimize/
├── src/
│   ├── pages/            # Route components (landing, auth, dashboard, pricing, ...)
│   ├── components/       # landing/, dashboard/, layout/, auth/, billing/, ui/ (shadcn)
│   ├── hooks/            # useAuth and other hooks
│   └── integrations/
│       └── supabase/     # Supabase client + generated types
├── supabase/
│   ├── functions/
│   │   ├── analyze-ad-account/   # Deno edge function (OpenAI call, auth, limits)
│   │   ├── delete-account/       # Deno edge function (self-serve account deletion)
│   │   ├── billing/              # Deno edge function (Stripe Checkout and Portal sessions)
│   │   └── stripe-webhook/       # Deno edge function (signed Stripe events → billing tables)
│   ├── migrations/       # Usage limits, account deletion, billing tables
│   └── tests/            # Usage-limit SQL and concurrency checks
├── public/               # Favicons and screenshots
└── docs/                 # DECISIONS.md, email-templates/
```

---

## 🗄 Database
Only what the code uses:

```
auth.users                      -- Supabase Auth (email/password, Google OAuth)

profiles                        -- read by the app (useAuth); a sign-up trigger
  id, email, full_name,         -- creates the row; users may update only
  avatar_url, created_at,       -- full_name and avatar_url (column grant)
  updated_at

analyze_usage_user_daily        -- AI analysis usage limits, written only through
analyze_usage_global_daily      -- the reserve_analyze_attempt() function that the
analyze_usage_user_cooldown     -- edge function calls (RLS on, no client access)

billing_customers               -- one Stripe test customer per user; written by the
  user_id, stripe_customer_id   -- billing function (RLS on, no client access)

billing_subscriptions           -- one row per Stripe test subscription; written only
  stripe_subscription_id,       -- by stripe-webhook; users can read their own rows
  user_id, plan, status, ...    -- (Settings → Billing)
```

Usage limits (defined in `supabase/migrations`): 5 analyses per user per day, 50 per day
across all users, and a 60-second cooldown per user.

Billing (Stripe test mode): the browser sends the `billing` function only
`{action: "checkout", plan: "pro" | "agency"}` or `{action: "portal"}`. The function maps the
plan to a price id from its secrets, builds return URLs from a fixed list (localhost:8080, the
production site, plus the old vercel.app address during the move), takes the user from the
access token, reuses one Stripe customer per user, refuses a second subscription (409), and
refuses live keys. `stripe-webhook` has JWT
checks off and verifies the `Stripe-Signature` header instead; each event only triggers a
fresh read of the subscription from Stripe, which is then upserted, so duplicate or
out-of-order events can't store stale data. Plans don't change any limit.

Account deletion (`delete-account` edge function): the user id comes only from the access
token. If the user has a Stripe test customer, the function deletes it first (which cancels
any subscription; an already-deleted customer counts as done; any other Stripe failure stops
the deletion so it can be retried). It then calls `delete_user_analyze_usage()` (service role only), which
removes that user's daily counts and cooldown row, since those tables have no foreign key
to `auth.users`. Then it calls `auth.admin.deleteUser`, and `profiles` (plus the tables that
reference it) and the billing tables go with the auth user through `ON DELETE CASCADE`. The
global daily counter is not touched.

The `profiles` table is referenced by `useAuth` and the generated types, but no migration
in this repo creates it. Ad accounts, campaigns, analytics and notifications shown in the
dashboard are demo data in the front-end code, not database rows.

---

## 🤖 AI Analysis Flow
```
User clicks "Analyze" on an ad account
         │
         ▼
Dialog shows the account's demo numbers;
user may edit spend, impressions, clicks,
conversions (checked in the browser:
clicks ≤ impressions, conversions ≤ clicks)
and clicks "Run analysis"
         │
         ▼
Guest → sign-in prompt, no request sent
Signed in → frontend sends POST request to
Supabase Edge Function with:
  - accountName
  - platform  
  - spend, impressions
  - clicks, conversions
         │
         ▼
Edge Function calculates:
  - CTR, CPC, Conversion Rate
         │
         ▼
OpenAI GPT-6 Luna analyzes metrics
and returns 3-5 prioritized
actionable recommendations
         │
         ▼
Recommendations displayed in
modal with copy-to-clipboard
```

---

## 🔐 Authentication Flow
```
Public routes:    /  /login  /signup  /pricing  /privacy
                  /forgot-password  /reset-password
Guest demo:       /dashboard  /ad-accounts
                  /campaigns  /analytics
Signed in only:   /settings

Logged-in users visiting /, /login or /signup
→ Auto-redirected to /dashboard (or to ?next=)

Logged-out users on demo routes
→ See demo data as "Guest"; they can edit the
  demo numbers in the Analyze dialog, but
  "Run analysis" opens a sign-in prompt and never
  calls the edge function. Edits are kept in this
  tab's sessionStorage, so after sign-in they are
  back on the same page with their edits. The
  analysis does not start on its own.

Logged-out users visiting /settings
→ Redirected to /login?next=/settings

After account deletion (Settings → Danger Zone)
→ Signed out in this browser, sent to / with an
  "Account deleted" message

After sign-in (email or Google)
→ Back to the page given by ?next= (known app
  routes and /pricing only; anything else goes
  to /dashboard)

After email sign-up (confirmation link)
→ The link opens a new tab at /login?next=…,
  which forwards to that page signed in (without
  the demo edits, which stay in the original tab).
  The original tab, still on "Check your email",
  follows to the same page with its edits. An
  expired or used link shows a notice on /login.

Guests choosing Pro or Agency on /pricing
→ Sent to /signup?next=/pricing; after sign-in
  they pick the plan again (no automatic
  redirect to Stripe)

Back from Stripe Checkout
→ Paid: /settings?billing=success shows
  "Updating your plan…" until the webhook has
  stored the plan. Cancelled: /pricing shows
  "Checkout cancelled"
```

---

## ☁️ Hosting and Demo Data

- The frontend is hosted on Vercel at adoptimize.odako.dev.
- Dashboard, campaigns, analytics and notification figures are demo data.
- Billing is real Stripe in test mode only: no real charges, and plans unlock nothing.
- Supabase Auth sends sign-up confirmation and password-reset emails through Resend as
  `AdOptimize <noreply@odako.dev>`; template copies are in `docs/email-templates/`.
- Auth is real (Supabase). AI analysis is real (OpenAI `gpt-6-luna` via the
  `analyze-ad-account` edge function) and rate limited; the metrics sent for analysis
  are the demo account's numbers, or the visitor's edits of them. Edits live only in
  the browser tab (sessionStorage); nothing is saved to Supabase.

---

## 🚀 Running Locally

### Prerequisites
- Node.js 20.19+ or 22.12+ (required by Vite 8)
- Git
- Deno (only to run the edge function tests)
- Supabase CLI (only needed to deploy the edge functions to your own Supabase project)

### Setup
```bash
# Clone the repository
git clone https://github.com/markoodakos/adoptimize.git
cd adoptimize

# Install dependencies
npm install

# Start development server
npm run dev
```

Open `http://localhost:8080` in your browser.

A local run talks to the live demo's Supabase project (its URL and publishable key are in
`src/integrations/supabase/client.ts`): sign-ups create real users there, and analyses
count toward the shared limit of 50 per day. To use your own Supabase project, change
`client.ts`.

### Environment
Supabase credentials are configured directly 
in `src/integrations/supabase/client.ts` 

The edge functions read their secrets from the Supabase project: `OPENAI_API_KEY`
(`analyze-ad-account`) and the Stripe test-mode secrets (`STRIPE_SECRET_KEY` as a
restricted `rk_test_` key, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_AGENCY`,
`STRIPE_WEBHOOK_SECRET`). Live keys are refused.

## 🗺 Planned

- Real ad-platform data (Meta, Google, YouTube)
- Team features

---

## 👤 About the Developer

**Marko Odak**\
Developer, [ODAKO](https://odako.dev)

I build web apps and SaaS products for founders and businesses; AdOptimize shows the full stack end to end.

🔗 [LinkedIn](https://www.linkedin.com/in/marko-odak-a229a9381/)\
🐙 [GitHub](https://github.com/markoodakos)

---

## 📌 Status

Portfolio demo: real auth and AI analysis, mock dashboard data.

© 2026 ODAKO. All rights reserved; this repository has no open-source license.

---
*Built by [ODAKO](https://odako.dev) with React, TypeScript, Supabase, and OpenAI.*
