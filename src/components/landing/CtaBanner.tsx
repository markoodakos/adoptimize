import { useState } from "react"
import { useNavigate } from "react-router"

const CtaBanner = () => {
  const navigate = useNavigate()
  const [hovered, setHovered] = useState(false)

  return (
    <section
      className="px-6 md:px-12"
      style={{
        background: "#00454A",
        paddingTop: "100px",
        paddingBottom: "100px",
        textAlign: "center"
      }}
    >
      <h2
        style={{
          fontSize: "clamp(32px, 4vw, 48px)",
          fontWeight: 800,
          color: "#FCFCFC",
          marginBottom: "16px",
          lineHeight: 1.1
        }}
      >
        Ready to Optimize Your Ads?
      </h2>
      <p
        style={{
          fontSize: "18px",
          color: "rgba(252,252,252,0.7)",
          marginBottom: "40px"
        }}
      >
        Built for agencies managing Facebook, Instagram and YouTube ads.
      </p>
      <button
        onClick={() => navigate("/signup")}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          background: hovered ? "rgba(236,251,169,0.85)" : "#ECFBA9",
          color: "#060606",
          padding: "16px 40px",
          borderRadius: "8px",
          fontSize: "16px",
          fontWeight: 700,
          border: "none",
          cursor: "pointer",
          transition: "background 0.2s ease"
        }}
      >
        Get Started Free
      </button>
    </section>
  )
}

export default CtaBanner
