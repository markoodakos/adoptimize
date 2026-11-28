# AdOptimize — AI-Powered Ad Optimization SaaS

> Scale your Facebook, Instagram and YouTube ads 
> smarter, faster and safer — with AI-powered 
> insights in one clean, conversion-focused dashboard.

![AdOptimize Dashboard](public/images/screen-dashboard.png)

---

## 🚀 Live Demo

🔗 [adoptimize-030ba79e.vercel.app](https://adoptimize-030ba79e.vercel.app/)

---

## 📌 What is AdOptimize?

AdOptimize is a full-stack SaaS application built 
for digital marketing agencies and performance 
marketers who manage ad campaigns across multiple 
platforms.

Instead of switching between Facebook Ads Manager, 
Google Ads, and YouTube Studio, AdOptimize brings 
everything into a single, clean dashboard — powered 
by AI analysis that delivers instant, actionable 
recommendations for every ad account.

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
  account, profile and AI usage counts through the
  `delete-account` edge function
- **Dark by Default** — The app pages start dark, with a
  light/dark toggle in the top bar and Settings; the choice
  is kept in the browser. The landing, pricing and privacy
  pages are always dark
- **Notifications Panel** — Alerts list with
  mark-as-read functionality (demo data)
- **Pricing Plans** — Three-tier pricing (Starter, 
  Pro, Agency) with annual/monthly toggle (UI only, billing not connected yet)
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
| OpenAI GPT-5 mini | Ad analysis engine |
| OpenAI Chat Completions API | AI recommendations |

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
│     (Vite + TypeScript)   │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│         Supabase Platform           │
│                                     │
│  ┌─────────┐  ┌──────────────────┐  │
│  │  Auth   │  │   PostgreSQL DB  │  │
│  │ (email  │  │   (4 tables +    │  │
│  │ + OAuth)│  │      RLS)        │  │
│  └─────────┘  └──────────────────┘  │
│                                     │
│  ┌──────────────────────────────┐   │
│  │      Edge Functions          │   │
│  │  analyze-ad-account          │   │
│  │  (Deno + OpenAI API)         │   │
│  │  delete-account              │   │
│  │  (self-serve deletion)       │   │
│  └──────────────────────────────┘   │
└─────────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│         OpenAI API                  │
│         GPT-5 mini                  │
│   (Ad performance analysis)         │
└─────────────────────────────────────┘
```

---

## 📁 Project Structure
```
adoptimize/
├── src/
│   ├── pages/            # Route components (landing, auth, dashboard, pricing, ...)
│   ├── components/       # landing/, dashboard/, layout/, auth/, ui/ (shadcn)
│   ├── hooks/            # useAuth and other hooks
│   └── integrations/
│       └── supabase/     # Supabase client + generated types
├── supabase/
│   ├── functions/
│   │   ├── analyze-ad-account/   # Deno edge function (OpenAI call, auth, limits)
│   │   └── delete-account/       # Deno edge function (self-serve account deletion)
│   ├── migrations/       # Usage-limit tables, reserve_analyze_attempt(), delete_user_analyze_usage()
│   └── tests/            # Usage-limit SQL and concurrency checks
├── e2e/                  # Playwright setup
├── public/               # Favicons and screenshots
└── docs/                 # DECISIONS.md
```

---

## 🗄 Database
Only what the code uses:

```
auth.users                      -- Supabase Auth (email/password, Google OAuth)

profiles                        -- read by the app (useAuth)
  id, email, full_name, avatar_url, created_at, updated_at

analyze_usage_user_daily        -- AI analysis usage limits, written only through
analyze_usage_global_daily      -- the reserve_analyze_attempt() function that the
analyze_usage_user_cooldown     -- edge function calls (RLS on, no client access)
```

Usage limits (defined in `supabase/migrations`): 5 analyses per user per day, 50 per day
across all users, and a 60-second cooldown per user.

Account deletion (`delete-account` edge function): the user id comes only from the access
token. The function first calls `delete_user_analyze_usage()` (service role only), which
removes that user's daily counts and cooldown row, since those tables have no foreign key
to `auth.users`. Then it calls `auth.admin.deleteUser`, and `profiles` (plus the tables that
reference it) go with the auth user through `ON DELETE CASCADE`. The global daily counter
is not touched.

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
OpenAI GPT-5 mini analyzes metrics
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
  back on the same page with their edits (not after
  an email-signup confirmation, which opens a new
  tab). The analysis does not start on its own.

Logged-out users visiting /settings
→ Redirected to /login?next=/settings

After account deletion (Settings → Danger Zone)
→ Signed out in this browser, sent to / with an
  "Account deleted" message

After sign-in (email or Google)
→ Back to the page given by ?next= (known app
  routes only; anything else goes to /dashboard)
```

---

## ☁️ Hosting and Demo Data

- The frontend is hosted on Vercel.
- Dashboard, campaigns, analytics and notification figures are demo data.
- Auth is real (Supabase). AI analysis is real (OpenAI `gpt-5-mini` via the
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

### Environment
Supabase credentials are configured directly 
in `src/integrations/supabase/client.ts` 

## 🗺 Planned

- Real ad-platform data (Meta, Google, YouTube)
- Stripe billing
- Team features

---

## 👤 About the Developer

**Marko Odak**
Founder & Developer, AdOptimize

Built by a developer who understands both 
the technical and strategic side of digital 
advertising. AdOptimize is designed to be 
the tool that was always missing.

🔗 [LinkedIn](https://www.linkedin.com/in/marko-odak-a229a9381/)
🐙 [GitHub](https://github.com/markoodakos)

---

## 📌 Status

Portfolio demo: real auth and AI analysis, mock dashboard data.

---
*Built with React, TypeScript, Supabase, and OpenAI.*
