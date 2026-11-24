import { Link } from "react-router"
import { useSession } from "@/hooks/useSession"
import logoDark from "@/assets/brand/adoptimize_logo_dark.svg"

// Header for the always-dark public pages (/pricing, /privacy): logo plus a back link that depends on the session.
const PublicPageHeader = () => {
  const { session, loading } = useSession()

  return (
    <nav className="flex items-center justify-between mb-16">
      <Link to="/" aria-label="AdOptimize home">
        <img src={logoDark} alt="AdOptimize" className="h-8" />
      </Link>
      {/* No link until the session is known, so it never flips; the min-height keeps the header steady. */}
      <div className="min-h-5">
        {!loading && (
          <Link
            to={session ? "/dashboard" : "/"}
            className="text-sm transition-colors"
            style={{ color: "rgba(255,255,255,0.6)" }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "#fff")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(255,255,255,0.6)")}
          >
            {session ? "← Back to dashboard" : "← Back to home"}
          </Link>
        )}
      </div>
    </nav>
  )
}

export default PublicPageHeader
