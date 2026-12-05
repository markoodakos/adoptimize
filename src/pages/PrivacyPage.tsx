import { useEffect } from "react"
import PublicPageHeader from "@/components/layout/PublicPageHeader"

const EMAIL = "marko@odako.dev"

const Email = () => <a href={`mailto:${EMAIL}`}>{EMAIL}</a>

const PrivacyPage = () => {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  return (
    <div className="min-h-screen" style={{ background: "#0a1a1a" }}>
      <div className="mx-auto max-w-6xl px-6 py-12">
        <PublicPageHeader />

        <article
          className={[
            "mx-auto max-w-[720px] pb-16 text-[15px] leading-relaxed text-white/70",
            "[&_h1]:mb-3 [&_h1]:text-4xl [&_h1]:font-bold [&_h1]:text-[#FCFCFC]",
            "[&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-[#FCFCFC]",
            "[&_p]:mb-4 [&_strong]:font-semibold [&_strong]:text-white/90",
            "[&_ul]:mb-4 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5",
            "[&_a]:text-[#ECFBA9] [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80",
          ].join(" ")}
        >
          <h1>Privacy Policy</h1>
          <p className="text-sm text-white/45">Last updated: 5 December 2026</p>

          <p>
            AdOptimize is a portfolio demo of an ad-optimization app. This page explains what
            personal data it handles, why, and what you can do about it. The dashboard figures are
            demo data; no real ad accounts are connected.
          </p>

          <h2>1. Who runs AdOptimize</h2>
          <p>
            ODAKO, sole proprietorship, owner Marko Odak
            <br />
            Krešimirova 56, 51000 Rijeka, Croatia
            <br />
            Registered in the Obrtni registar, Primorsko-Goranska County, MBO 98183532
            <br />
            Contact: <Email />
          </p>
          <p>ODAKO is the controller of the personal data described here.</p>

          <h2>2. What data we collect</h2>
          <p>
            <strong>If you only browse or use the guest demo:</strong> no account and no personal
            data stored by us. Our hosting provider records technical request data (such as IP
            address, browser and time of the request) to deliver and protect the site.
          </p>
          <p>
            <strong>If you create an account:</strong>
          </p>
          <ul>
            <li>Email address</li>
            <li>Name, if you give it or sign in with Google</li>
            <li>
              Profile photo link, if you sign in with Google (the photo itself stays on
              Google&apos;s servers)
            </li>
            <li>
              Sign-in data kept by our authentication provider (password stored only as a secure
              hash, sign-in times, technical logs)
            </li>
          </ul>
          <p>
            <strong>If you run an AI analysis (this requires an account):</strong>
          </p>
          <ul>
            <li>
              How many analyses you ran per day and when you ran the last one (to enforce the usage
              limit)
            </li>
            <li>
              The analysis result is shown to you and not saved. To create it, we send OpenAI only
              the name of the demo ad account and the metrics in the dialog (spend, impressions,
              clicks, conversions). Your name, email and user ID are not sent.
            </li>
          </ul>
          <p>
            <strong>If you start a test subscription (Pro or Agency):</strong>
          </p>
          <ul>
            <li>
              Your plan, its status, and its renewal or cancellation date, plus the IDs Stripe gives
              your customer record and subscription
            </li>
            <li>
              Card and billing details are typed on Stripe&apos;s own checkout page and go to Stripe
              directly. We never see or store card numbers. Billing runs in Stripe test mode only:
              no real payments are taken, so don&apos;t enter real card details.
            </li>
          </ul>

          <h2>3. Why we use it and on what legal basis</h2>
          <ul>
            <li>
              <strong>
                To provide your account (including sign-up confirmation and password-reset emails),
                the AI analysis and test billing
              </strong>{" "}
              — performance of a contract (Art. 6(1)(b) GDPR).
            </li>
            <li>
              <strong>To answer you when you email us</strong> — taking steps at your request before
              entering into a contract (Art. 6(1)(b) GDPR) and our legitimate interest in responding
              to inquiries (Art. 6(1)(f) GDPR).
            </li>
            <li>
              <strong>To keep the service secure and limit usage costs</strong> (rate limits,
              request logs) — our legitimate interest in running a safe, affordable service (Art.
              6(1)(f) GDPR).
            </li>
          </ul>
          <p>
            We don&apos;t use your data for advertising, don&apos;t sell it and don&apos;t build
            profiles.
          </p>

          <h2>4. Who receives it</h2>
          <p>We use these service providers, who process data on our behalf:</p>
          <ul>
            <li>
              <strong>Supabase</strong> — sign-in and database. Data is stored in Frankfurt,
              Germany.
            </li>
            <li>
              <strong>Resend</strong> (Plus Five Five, Inc., USA) — only for sign-up confirmation
              and password-reset emails. It receives your email address and the content of those
              emails, including the confirmation or reset link, and records whether they were
              delivered. We don&apos;t track whether you open them or click the link. For some
              purposes, such as preventing abuse and meeting its own legal duties, Resend acts as an
              independent controller of data about these emails (such as sender, recipient and
              activity logs) under its own privacy policy.
            </li>
            <li>
              <strong>Spacemail</strong> (Spaceship, Inc., USA) — only if you email us. It hosts the
              mailbox for our contact address, so it receives and stores your email address, your
              message and our correspondence with you. Spaceship says it processes data on servers
              in the United States.
            </li>
            <li>
              <strong>Vercel</strong> — hosting of the website and request logs.
            </li>
            <li>
              <strong>OpenAI</strong> — generates the AI analysis from the demo ad account&apos;s
              name and metrics only.
            </li>
            <li>
              <strong>Google</strong> — only if you choose &quot;Continue with Google&quot;. Google
              confirms your identity and shares your name, email and profile photo link with us.
              When the app shows your photo, your browser loads it from Google.
            </li>
            <li>
              <strong>Stripe</strong> (Stripe Payments Europe, Limited, Ireland) — only if you start
              a test subscription. Stripe runs the hosted checkout and billing pages in test mode.
              From us it receives only an internal user ID; it also receives what you type on its
              pages. For some purposes, such as its own legal and fraud-prevention duties, Stripe
              acts as an independent controller under its own privacy policy.
            </li>
          </ul>

          <h2>5. Transfers outside the EU</h2>
          <p>
            Our database is in the EU. Vercel, OpenAI, Google, Stripe, Resend and Spaceship
            (Spacemail) are US companies or part of US groups, so some data may be processed in the
            United States. Resend stores its email records there. These transfers rely on a
            European Commission adequacy decision (such as the EU–US Data Privacy Framework) or on
            the Commission&apos;s Standard Contractual Clauses.
          </p>

          <h2>6. How long we keep it</h2>
          <ul>
            <li>
              Account data, usage counts and billing records: as long as your account exists. When
              you delete your account (section 8), this data is deleted immediately.
            </li>
            <li>
              Hosting and sign-in logs: kept for a short period by Vercel and Supabase under their
              own retention rules.
            </li>
            <li>
              Sign-up confirmation and password-reset emails: Resend keeps them and their delivery
              logs for 30 days on the plan we use, and backups for a further short period. If an
              email to you permanently bounces or is reported as spam, Resend keeps your address on
              a block list until it is removed.
            </li>
            <li>
              Emails you send us: kept only for as long as necessary to respond to and follow up on
              your message, unless the law requires us to keep them longer. Spacemail&apos;s backups
              may keep copies for up to 4 more weeks.
            </li>
            <li>
              Stripe may keep records about a deleted customer where its own legal duties require
              it, under its own retention rules.
            </li>
          </ul>

          <h2>7. Cookies and browser storage</h2>
          <p>
            AdOptimize sets no advertising or analytics cookies and uses no tracking tools. It
            stores a few items in your browser that the app needs to work:
          </p>
          <ul>
            <li>your sign-in session (if you sign in)</li>
            <li>whether the sidebar is collapsed</li>
            <li>
              temporary demo edits and the page to return to after Google sign-in (cleared when you
              close the tab)
            </li>
          </ul>
          <p>
            Because these are needed for the features you use, no cookie consent banner is shown.
          </p>
          <p>
            AdOptimize&apos;s pages load no Stripe scripts. If you open checkout or Manage billing,
            you are on Stripe&apos;s own pages, which set their own cookies under Stripe&apos;s
            privacy policy.
          </p>

          <h2>8. Your rights</h2>
          <p>
            You have the right to access your data, correct it, delete it, restrict or object to its
            processing, and receive it in a portable format.
          </p>
          <p>
            To delete your account, sign in and open Settings → Danger Zone → Delete account. This
            immediately and permanently deletes your account, your profile, your AI usage counts and
            your billing records from our database, and deletes your Stripe customer record, which
            cancels any test subscription straight away. It can&apos;t be undone. Hosting, sign-in and
            email delivery logs are not part of your account; they expire under the providers&apos;
            own retention rules (section 6). If you used &quot;Continue with Google&quot;, you can
            also remove AdOptimize&apos;s access in your Google Account settings.
          </p>
          <p>
            For any other request, or if you can&apos;t sign in, email <Email />; we answer within
            one month.
          </p>
          <p>
            You can also complain to the Croatian data protection authority, the Agencija za zaštitu
            osobnih podataka (AZOP),{" "}
            <a href="https://azop.hr" target="_blank" rel="noopener noreferrer">
              azop.hr
            </a>
            .
          </p>

          <h2>9. Children</h2>
          <p>
            AdOptimize is not intended for anyone under 16, and we don&apos;t knowingly collect
            their data.
          </p>

          <h2>10. Security</h2>
          <p>
            Data travels over encrypted connections (HTTPS). Database access is restricted so each
            signed-in user can only read their own data, and AI usage is limited per user and per
            day.
          </p>

          <h2>11. Changes</h2>
          <p>If this policy changes, we update this page and the date at the top.</p>

          <h2>12. Contact</h2>
          <p>
            Questions about privacy: <Email />
          </p>
        </article>
      </div>
    </div>
  )
}

export default PrivacyPage
