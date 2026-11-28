import Navbar from "@/components/landing/Navbar"
import Hero from "@/components/landing/Hero"
import Features from "@/components/landing/Features"
import HowItWorks from "@/components/landing/HowItWorks"
import KeyBenefits from "@/components/landing/KeyBenefits"
import PricingPreview from "@/components/landing/PricingPreview"
import About from "@/components/landing/About"
import CtaBanner from "@/components/landing/CtaBanner"
import Footer from "@/components/landing/Footer"
import SupportModal from "@/components/layout/SupportModal"
import { useState, useEffect } from "react"
import { useLocation, useNavigate } from "react-router"
import { supabase } from "@/integrations/supabase/client"

const Landing = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    // After self-serve deletion (Settings > Danger Zone) the user no longer exists. Sign out
    // here, once /settings and its ProtectedRoute are gone, and only then decide; the
    // supabase-js client has no lock, so a getSession() started alongside the sign-out
    // could still read the old session. For this visit there is no /dashboard redirect,
    // even if the sign-out throws. The state is cleared so a reload doesn't repeat it.
    const accountDeleted =
      (location.state as { accountDeleted?: unknown } | null)?.accountDeleted === true
    if (accountDeleted) {
      const signOutLocally = async () => {
        try {
          await supabase.auth.signOut({ scope: "local" })
        } catch {
          // Stay on / regardless.
        }
        navigate("/", { replace: true, state: null })
        setChecking(false)
      }
      void signOutLocally()
      return
    }

    supabase.auth.getSession().then(
      ({ data: { session } }) => {
        if (session) {
          navigate("/dashboard", { replace: true })
        } else {
          setChecking(false)
        }
      }
    )
  }, [])

  const [supportOpen, setSupportOpen] = useState(false)

  if (checking) return null

  return (
    <div className="min-h-screen" style={{ background: "#060606" }}>
      <Navbar onContactClick={() => setSupportOpen(true)} />
      <Hero />
      <Features />
      <HowItWorks />
      <KeyBenefits />
      <PricingPreview onContactClick={() => setSupportOpen(true)} />
      <About />
      <CtaBanner />
      <Footer onContactClick={() => setSupportOpen(true)} />

      <SupportModal
        isOpen={supportOpen}
        onClose={() => setSupportOpen(false)}
      />
    </div>
  )
}

export default Landing
