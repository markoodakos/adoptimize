import { Linkedin, Github } from "lucide-react"
import { Link, useNavigate } from "react-router"
import logoDark from "@/assets/brand/adoptimize_logo_dark.svg"

interface FooterProps {
  onContactClick: () => void
}

const columns = [
  {
    heading: "PRODUCT",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Pricing", href: null, scrollTo: "pricing" },
      { label: "Features", href: null, scrollTo: "features" },
      { label: "Analytics", href: "/analytics" },
    ],
  },
  {
    heading: "COMPANY",
    links: [
      { label: "About", href: null, scrollTo: "about" },
      { label: "Contact", href: null, action: "contact" },
    ],
  },
]

const Footer = ({ onContactClick }: FooterProps) => {
  const navigate = useNavigate()

  const handleLink = (link: any) => {
    if (link.action === "contact") {
      onContactClick()
      return
    }
    if (link.scrollTo) {
      const el = document.getElementById(link.scrollTo)
      if (el) el.scrollIntoView({ behavior: "smooth" })
      return
    }
    if (link.href) {
      navigate(link.href)
    }
  }

  return (
    <footer
      className="px-6 md:px-12"
      style={{
        background: "#060606",
        paddingTop: "64px",
        paddingBottom: "32px",
      }}
    >
      <style>{`
        @media (max-width: 768px) {
          .footer-top {
            flex-direction: column;
            gap: 40px;
          }
          .footer-links-group {
            flex-wrap: wrap;
            gap: 40px;
          }
          .footer-bottom {
            flex-direction: column;
            gap: 16px;
            text-align: center;
          }
        }
      `}</style>

      <div style={{ maxWidth: "1280px", margin: "0 auto" }}>
        {/* TOP ROW */}
        <div
          className="footer-top"
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: "48px",
          }}
        >
          {/* LEFT — Brand block */}
          <div>
            <img src={logoDark} alt="AdOptimize" className="h-7 mb-4" />
            <p
              style={{
                fontSize: "14px",
                color: "rgba(252,252,252,0.45)",
                maxWidth: "260px",
                lineHeight: 1.6,
              }}
            >
              AI-powered ad optimization for modern agencies.
            </p>
          </div>

          {/* RIGHT — Link columns */}
          <div
            className="footer-links-group"
            style={{
              display: "flex",
              gap: "80px",
            }}
          >
            {columns.map((col) => (
              <div key={col.heading}>
                <p
                  style={{
                    fontSize: "11px",
                    letterSpacing: "2px",
                    color: "rgba(252,252,252,0.35)",
                    fontWeight: 600,
                    marginBottom: "20px",
                    textTransform: "uppercase",
                  }}
                >
                  {col.heading}
                </p>
                {col.links.map((link) => (
                  <button
                    key={link.label}
                    onClick={() => handleLink(link)}
                    className="footer-link"
                    style={{
                      fontSize: "14px",
                      color: "rgba(252,252,252,0.55)",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      padding: 0,
                      display: "block",
                      marginBottom: "14px",
                      textAlign: "left",
                      transition: "color 0.2s ease",
                    }}
                    onMouseEnter={(e) => {
                      ;(e.currentTarget as HTMLButtonElement).style.color = "#ECFBA9"
                    }}
                    onMouseLeave={(e) => {
                      ;(e.currentTarget as HTMLButtonElement).style.color =
                        "rgba(252,252,252,0.55)"
                    }}
                  >
                    {link.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* BOTTOM BAR */}
        <div
          className="footer-bottom"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: "24px",
            borderTop: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "8px 24px" }}>
            <p style={{ fontSize: "13px", color: "rgba(252,252,252,0.35)" }}>
              © 2026 AdOptimize. All rights reserved.
            </p>
            <Link
              to="/privacy"
              style={{
                fontSize: "13px",
                color: "rgba(252,252,252,0.55)",
                transition: "color 0.2s ease",
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLAnchorElement).style.color = "#ECFBA9"
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLAnchorElement).style.color =
                  "rgba(252,252,252,0.55)"
              }}
            >
              Privacy
            </Link>
          </div>

          {/* Social icons */}
          <div style={{ display: "flex", gap: "16px" }}>
            <a
              href="https://www.linkedin.com/in/marko-odak-a229a9381/"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "rgba(252,252,252,0.4)",
                transition: "color 0.2s ease",
                cursor: "pointer",
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLAnchorElement).style.color = "#ECFBA9"
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLAnchorElement).style.color =
                  "rgba(252,252,252,0.4)"
              }}
            >
              <Linkedin size={18} />
            </a>
            <a
              href="https://github.com/markoodakos/adoptimize"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "rgba(252,252,252,0.4)",
                transition: "color 0.2s ease",
                cursor: "pointer",
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLAnchorElement).style.color = "#ECFBA9"
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLAnchorElement).style.color =
                  "rgba(252,252,252,0.4)"
              }}
            >
              <Github size={18} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default Footer
