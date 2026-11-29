import { useState, useEffect } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { Check, X, ChevronDown, ChevronUp, Loader2 } from "lucide-react"
import PublicPageHeader from "@/components/layout/PublicPageHeader"
import { ToastAction } from "@/components/ui/toast"
import { useSession } from "@/hooks/useSession"
import { useToast } from "@/hooks/use-toast"
import {
  ANNUAL_UNAVAILABLE,
  DEMO_PLANS_NOTE,
  TEST_MODE_LABEL,
  goToStripe,
  requestBilling,
  type PaidPlan,
} from "@/lib/billing"
import { signInPath } from "@/lib/returnTo"

const plans = [
  {
    id: "starter",
    label: "Starter",
    badge: null as string | null,
    monthlyPrice: null as number | null,
    annualPrice: null as number | null,
    priceLabel: "Free" as string | null,
    sub: "Perfect for getting started",
    cta: "Get Started",
    ctaHref: "/signup" as string | null,
    checkoutPlan: null as PaidPlan | null,
    highlighted: false,
    features: [
      { text: "2 ad accounts", included: true },
      { text: "5 AI analyses per day", included: true },
      { text: "1 platform", included: true },
      { text: "Up to 10 campaigns tracked", included: true },
      { text: "Email support", included: true },
      { text: "Export recommendations", included: false },
      { text: "Advanced analytics", included: false },
      { text: "Team members", included: false },
      { text: "Custom reports", included: false },
    ],
  },
  {
    id: "pro",
    label: "Pro",
    badge: "Most Popular",
    monthlyPrice: 49,
    annualPrice: 39,
    priceLabel: null,
    sub: "For freelancers and growing agencies",
    cta: "Get Started",
    ctaHref: null,
    checkoutPlan: "pro" as PaidPlan,
    highlighted: true,
    features: [
      { text: "10 ad accounts", included: true },
      { text: "5 AI analyses a day (demo limit)", included: true },
      { text: "All 3 platforms", included: true },
      { text: "Unlimited campaigns", included: true },
      { text: "Export recommendations", included: true },
      { text: "Priority email support", included: true },
      { text: "Advanced analytics", included: true },
      { text: "Team members", included: false },
      { text: "Custom reports", included: false },
    ],
  },
  {
    id: "agency",
    label: "Agency",
    badge: null,
    monthlyPrice: 149,
    annualPrice: 119,
    priceLabel: null,
    sub: "For teams managing multiple clients",
    cta: "Get Started",
    ctaHref: null,
    checkoutPlan: "agency" as PaidPlan,
    highlighted: false,
    features: [
      { text: "Unlimited ad accounts", included: true },
      { text: "5 AI analyses a day (demo limit)", included: true },
      { text: "All 3 platforms", included: true },
      { text: "Unlimited campaigns", included: true },
      { text: "Export recommendations", included: true },
      { text: "Advanced analytics", included: true },
      { text: "5 team members", included: true },
      { text: "Custom reports", included: true },
      { text: "Priority support", included: true },
    ],
  },
]

const tableRows = [
  { feature: "Ad accounts", starter: "2", pro: "10", agency: "Unlimited" },
  { feature: "AI analyses", starter: "5/day", pro: "5/day (demo limit)", agency: "5/day (demo limit)" },
  { feature: "Platforms", starter: "1", pro: "All 3", agency: "All 3" },
  { feature: "Campaigns tracked", starter: "10", pro: "Unlimited", agency: "Unlimited" },
  { feature: "Export recommendations", starter: false, pro: true, agency: true },
  { feature: "Advanced analytics", starter: false, pro: true, agency: true },
  { feature: "Team members", starter: false, pro: false, agency: "5" },
  { feature: "Custom reports", starter: false, pro: false, agency: true },
  { feature: "Support", starter: "Email", pro: "Priority", agency: "Priority" },
]

const faqs = [
  {
    q: "Is billing live?",
    a: "Only in Stripe test mode. AdOptimize is a portfolio demo: sign-in and the AI analysis are real, and the dashboard uses demo data. Pro and Agency open Stripe's hosted checkout in test mode, where the test card 4242 4242 4242 4242 works and no real money moves. Don't enter real card details. Plans don't change anything in the demo: every account gets 5 AI analyses a day. Your test plan shows in Settings → Billing, where you can switch or cancel it.",
  },
  {
    q: "Are there limits on AI analyses?",
    a: "In this demo, every signed-in account can run 5 AI analyses per day (UTC), with a short cooldown between runs. The limits keep AI costs predictable.",
  },
]

const PricingPage = () => {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const [annual, setAnnual] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [pendingPlan, setPendingPlan] = useState<PaidPlan | null>(null)
  const { session, loading: sessionLoading } = useSession()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { toast } = useToast()

  // Back from Stripe Checkout without paying.
  useEffect(() => {
    if (searchParams.get("billing") !== "cancelled") return
    toast({ title: "Checkout cancelled", description: "Nothing was charged." })
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams, toast])

  const startCheckout = async (plan: PaidPlan) => {
    if (annual || sessionLoading || pendingPlan) return
    if (!session) {
      navigate(signInPath("/pricing", "/signup"))
      return
    }
    setPendingPlan(plan)
    const result = await requestBilling({ action: "checkout", plan })
    if (result.ok) {
      // The page unloads; the button stays in its loading state until then.
      goToStripe(result.url)
      return
    }
    setPendingPlan(null)
    if (result.reason === "unauthorized") {
      toast({ title: "Session expired", description: "Sign in again to continue.", variant: "destructive" })
    } else if (result.reason === "already_subscribed") {
      toast({
        title: "You already have a plan",
        description: "Manage or change it in Settings → Billing.",
        action: (
          <ToastAction altText="Open Settings" onClick={() => navigate("/settings")}>
            Settings
          </ToastAction>
        ),
      })
    } else {
      toast({ title: "Couldn't start checkout", description: "Please try again.", variant: "destructive" })
    }
  }

  return (
    <div className="min-h-screen" style={{ background: "#0a1a1a" }}>
      <div className="mx-auto max-w-6xl px-6 py-12">

        {/* ── SECTION 1 — HEADER ── */}
        <PublicPageHeader />

        <div className="text-center mb-16">
          <h1
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{ color: "#FCFCFC" }}
          >
            Simple, transparent pricing
          </h1>
          <p
            className="text-xs mb-8"
            style={{ color: "rgba(255,255,255,0.45)" }}
          >
            {DEMO_PLANS_NOTE}
          </p>

          {/* Billing toggle */}
          <div className="inline-flex items-center gap-3">
            <span
              className="text-sm font-medium"
              style={{ color: annual ? "rgba(255,255,255,0.5)" : "#FCFCFC" }}
            >
              Monthly
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={annual}
              aria-label="Annual billing"
              onClick={() => setAnnual((prev) => !prev)}
              className="relative w-12 h-6 rounded-full transition-colors duration-300"
              style={{
                background: annual ? "#ECFBA9" : "rgba(255,255,255,0.15)",
              }}
            >
              <span
                className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform duration-300"
                style={{
                  background: annual ? "#060606" : "#FCFCFC",
                  transform: annual ? "translateX(24px)" : "translateX(0)",
                }}
              />
            </button>
            <span
              className="text-sm font-medium"
              style={{ color: annual ? "#FCFCFC" : "rgba(255,255,255,0.5)" }}
            >
              Annual
            </span>
            <span
              className="text-xs font-semibold px-2 py-0.5 rounded-full"
              style={{ background: "#ECFBA9", color: "#060606" }}
            >
              Save 20%
            </span>
          </div>
        </div>

        {/* ── SECTION 2 — PRICING CARDS ── */}
        <div
          id="billing-test-mode"
          className="max-w-2xl mx-auto mb-10 rounded-xl px-5 py-4 text-center text-sm"
          style={{
            background: "rgba(236,251,169,0.06)",
            border: "1px solid rgba(236,251,169,0.25)",
            color: "rgba(255,255,255,0.75)",
          }}
        >
          <p>{TEST_MODE_LABEL}</p>
          {annual && (
            <p className="mt-2 font-medium" style={{ color: "#ECFBA9" }}>
              {ANNUAL_UNAVAILABLE}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-24">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="relative rounded-2xl p-6 flex flex-col"
              style={{
                background: plan.highlighted
                  ? "rgba(0,69,74,0.35)"
                  : "rgba(255,255,255,0.04)",
                border: plan.highlighted
                  ? "1px solid #00454A"
                  : "1px solid rgba(255,255,255,0.08)",
              }}
            >
              {/* Most Popular badge */}
              {plan.badge && (
                <span
                  className="absolute -top-3 left-1/2 -translate-x-1/2 text-xs font-semibold px-3 py-1 rounded-full"
                  style={{ background: "#ECFBA9", color: "#060606" }}
                >
                  {plan.badge}
                </span>
              )}

              {/* Plan label */}
              <h3
                className="text-lg font-semibold mb-4"
                style={{ color: "#FCFCFC" }}
              >
                {plan.label}
              </h3>

              {/* Price */}
              <div className="mb-2">
                {plan.priceLabel ? (
                  <span
                    className="text-4xl font-bold"
                    style={{ color: "#FCFCFC" }}
                  >
                    {plan.priceLabel}
                  </span>
                ) : (
                  <div className="flex items-baseline gap-1">
                    <span
                      className="text-4xl font-bold"
                      style={{ color: "#FCFCFC" }}
                    >
                      ${annual ? plan.annualPrice : plan.monthlyPrice}
                    </span>
                    <span
                      className="text-sm"
                      style={{ color: "rgba(255,255,255,0.5)" }}
                    >
                      /mo
                    </span>
                  </div>
                )}
                {annual && plan.annualPrice && (
                  <p
                    className="text-xs mt-1"
                    style={{ color: "rgba(255,255,255,0.4)" }}
                  >
                    Billed annually
                  </p>
                )}
              </div>

              {/* Sub */}
              <p
                className="text-sm mb-6"
                style={{ color: "rgba(255,255,255,0.5)" }}
              >
                {plan.sub}
              </p>

              {/* CTA button */}
              {plan.checkoutPlan ? (
                <button
                  type="button"
                  onClick={() => startCheckout(plan.checkoutPlan!)}
                  disabled={annual || sessionLoading || pendingPlan !== null}
                  aria-describedby="billing-test-mode"
                  aria-busy={pendingPlan === plan.checkoutPlan}
                  className="w-full py-2.5 rounded-lg text-sm font-semibold mb-6 transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                  style={
                    plan.highlighted
                      ? { background: "#ECFBA9", color: "#060606" }
                      : {
                          background: "rgba(0,69,74,0.4)",
                          border: "1px solid #00454A",
                          color: "#ECFBA9",
                        }
                  }
                >
                  {pendingPlan === plan.checkoutPlan && <Loader2 size={16} className="animate-spin" />}
                  {pendingPlan === plan.checkoutPlan ? "Opening checkout…" : plan.cta}
                </button>
              ) : (
                <Link
                  to={plan.ctaHref!}
                  className="w-full py-2.5 rounded-lg text-sm font-semibold mb-6 transition-opacity hover:opacity-90 text-center block"
                  style={
                    plan.highlighted
                      ? { background: "#ECFBA9", color: "#060606" }
                      : {
                          background: "rgba(0,69,74,0.4)",
                          border: "1px solid #00454A",
                          color: "#ECFBA9",
                        }
                  }
                >
                  {plan.cta}
                </Link>
              )}

              {/* Features list */}
              <ul className="flex flex-col gap-3 mt-auto">
                {plan.features.map((feature, i) => (
                  <li key={i} className="flex items-center gap-2">
                    {feature.included ? (
                      <Check size={16} style={{ color: "#ECFBA9" }} />
                    ) : (
                      <X size={16} style={{ color: "rgba(255,255,255,0.2)" }} />
                    )}
                    <span
                      className="text-sm"
                      style={{
                        color: feature.included
                          ? "rgba(255,255,255,0.8)"
                          : "rgba(255,255,255,0.3)",
                      }}
                    >
                      {feature.text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* ── SECTION 3 — COMPARISON TABLE ── */}
        <div className="mb-24">
          <h2
            className="text-2xl font-bold text-center mb-8"
            style={{ color: "#FCFCFC" }}
          >
            Full comparison
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ color: "rgba(255,255,255,0.8)" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
                  <th className="text-left py-3 px-4 font-medium" style={{ color: "rgba(255,255,255,0.5)" }}>
                    Feature
                  </th>
                  <th className="py-3 px-4 font-medium text-center">Starter</th>
                  <th className="py-3 px-4 font-medium text-center">Pro</th>
                  <th className="py-3 px-4 font-medium text-center">Agency</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row, i) => (
                  <tr
                    key={i}
                    style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}
                  >
                    <td className="py-3 px-4" style={{ color: "rgba(255,255,255,0.7)" }}>
                      {row.feature}
                    </td>
                    {(["starter", "pro", "agency"] as const).map((plan) => (
                      <td key={plan} className="py-3 px-4 text-center">
                        {typeof row[plan] === "boolean" ? (
                          row[plan] ? (
                            <Check size={16} className="inline-block" style={{ color: "#ECFBA9" }} />
                          ) : (
                            <X size={16} className="inline-block" style={{ color: "rgba(255,255,255,0.2)" }} />
                          )
                        ) : (
                          <span style={{ color: "rgba(255,255,255,0.8)" }}>
                            {row[plan] as string}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── SECTION 4 — FAQ ── */}
        <div className="mb-24">
          <h2
            className="text-2xl font-bold text-center mb-8"
            style={{ color: "#FCFCFC" }}
          >
            Frequently asked questions
          </h2>

          <div className="max-w-2xl mx-auto flex flex-col gap-2">
            {faqs.map((faq, i) => (
              <div
                key={i}
                className="rounded-xl overflow-hidden"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left text-sm font-medium transition-colors"
                  style={{ color: "#FCFCFC" }}
                >
                  {faq.q}
                  {openFaq === i ? (
                    <ChevronUp size={16} style={{ color: "rgba(255,255,255,0.5)" }} />
                  ) : (
                    <ChevronDown size={16} style={{ color: "rgba(255,255,255,0.5)" }} />
                  )}
                </button>
                {openFaq === i && (
                  <div className="px-5 pb-4">
                    <p className="text-sm" style={{ color: "rgba(255,255,255,0.6)" }}>
                      {faq.a}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ── SECTION 5 — BOTTOM CTA BANNER ── */}
        <div className="text-center py-16">
          <h2
            className="text-3xl font-bold mb-4"
            style={{ color: "#FCFCFC" }}
          >
            Ready to scale your ads smarter?
          </h2>
          <p
            className="text-base mb-8"
            style={{ color: "rgba(255,255,255,0.6)" }}
          >
            Built for agencies managing Facebook, Instagram and YouTube ads.
          </p>
          <Link
            to="/signup"
            className="inline-block px-8 py-3 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"
            style={{ background: "#ECFBA9", color: "#060606" }}
          >
            Get Started Free
          </Link>
        </div>
      </div>

    </div>
  )
}

export default PricingPage
