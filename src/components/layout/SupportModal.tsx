import { Linkedin, X } from "lucide-react"

interface SupportModalProps {
  isOpen: boolean
  onClose: () => void
}

const LINKEDIN_URL = "https://www.linkedin.com/in/marko-odak-a229a9381/"

const SupportModal = ({ isOpen, onClose }: SupportModalProps) => {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-nearblack/60"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[var(--radius-card)] bg-card p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <h2 className="text-lg font-semibold text-foreground">Contact Support</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed mb-6">
          AdOptimize is a portfolio demo, so there&apos;s no support inbox. For questions or work
          inquiries, message me on LinkedIn.
        </p>

        <a
          href={LINKEDIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-primary text-primary-foreground py-2.5 text-sm font-semibold transition-opacity hover:opacity-90"
        >
          <Linkedin size={16} />
          Message me on LinkedIn
        </a>
      </div>
    </div>
  )
}

export default SupportModal
