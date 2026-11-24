import { useEffect, useState } from "react";
import { LayoutDashboard, CreditCard, Megaphone, BarChart2, Tag, Settings, X, LogOut, LogIn, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import logoLight from "@/assets/brand/adoptimize_logo_light.svg";
import logoDark from "@/assets/brand/adoptimize_logo_dark.svg";
import { supabase } from "@/integrations/supabase/client";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { signInPath } from "@/lib/returnTo";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

// Desktop only: whether the sidebar is collapsed to icons. Listed on /privacy (section 7).
const COLLAPSED_KEY = "adoptimize-sidebar-collapsed";

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onConnectClick?: () => void;
}

const Sidebar = ({ isOpen, onClose, onConnectClick }: SidebarProps) => {
  const { profile, loading, isGuest, getInitials } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const showConnectBtn = location.pathname !== "/settings";
  const [isDark, setIsDark] = useState(
    () => document.documentElement.classList.contains("dark")
  );
  // Each page mounts its own Sidebar, so the stored value is read once per page.
  const [collapsed, setCollapsed] = useState(readCollapsed);
  // Classes that apply only on desktop while collapsed; the mobile drawer always shows labels.
  const whenCollapsed = (classes: string) => (collapsed ? classes : "");

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      if (next) localStorage.setItem(COLLAPSED_KEY, "1");
      else localStorage.removeItem(COLLAPSED_KEY);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
  };

  const navItems = [
    { label: "Overview", icon: LayoutDashboard, path: "/dashboard" },
    { label: "Ad Accounts", icon: CreditCard, path: "/ad-accounts" },
    { label: "Campaigns", icon: Megaphone, path: "/campaigns" },
    { label: "Analytics", icon: BarChart2, path: "/analytics" },
    { label: "Pricing", icon: Tag, path: "/pricing" },
    { label: "Settings", icon: Settings, path: "/settings" },
  ];

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <TooltipProvider delayDuration={150}>
      {/* Backdrop — below lg only */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-foreground/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar panel: the demo banner's primary/5 tint, laid over the background so the
          mobile drawer stays opaque */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 lg:static lg:shrink-0
          w-[280px] ${collapsed ? "lg:w-[68px] lg:px-3" : "lg:w-[210px]"}
          bg-background [background-image:linear-gradient(hsl(var(--primary)/0.05),hsl(var(--primary)/0.05))]
          shadow-2xl lg:shadow-none
          flex flex-col
          transition-[transform,width] duration-300
          ease-in-out
          lg:translate-x-0
          border-r border-primary/20
          p-6 px-4 overflow-y-auto
          ${isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
      >
        {/* Close button — mobile only */}
        <button
          onClick={onClose}
          className="lg:hidden absolute top-4 right-4 text-foreground/60 hover:opacity-70 transition-opacity"
        >
          <X size={20} />
        </button>

        {/* Logo: the mark alone when collapsed */}
        <div className={`flex items-center gap-2.5 pb-8 ${whenCollapsed("lg:justify-center")}`}>
          <img
            src={isDark ? logoDark : logoLight}
            alt="AdOptimize"
            className={`h-7 w-auto object-contain object-left ${whenCollapsed("lg:hidden")}`}
          />
          {collapsed && (
            <img src="/adoptimize_favicon_32.png" alt="AdOptimize" className="hidden lg:block h-7 w-7" />
          )}
        </div>

        {/* Navigation */}
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Tooltip key={item.path}>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => {
                      navigate(item.path);
                      if (window.innerWidth < 1024) onClose();
                    }}
                    aria-current={isActive ? "page" : undefined}
                    className={`
                      w-full flex items-center gap-3
                      px-3 py-2.5 rounded-lg text-sm
                      font-medium transition-colors
                      ${whenCollapsed("lg:justify-center")}
                      ${isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-primary/5 hover:text-foreground"
                      }
                    `}
                  >
                    <item.icon size={18} className="flex-shrink-0" />
                    <span className={whenCollapsed("lg:sr-only")}>{item.label}</span>
                  </button>
                </TooltipTrigger>
                {/* Labels are hidden only when collapsed on desktop */}
                {collapsed && (
                  <TooltipContent side="right" className="hidden lg:block">{item.label}</TooltipContent>
                )}
              </Tooltip>
            );
          })}
        </nav>

        {/* Mobile Connect Account */}
        {showConnectBtn && (
          <div className="lg:hidden mx-4 pt-4 mb-4 border-t border-border">
            <button
              onClick={() => {
                onClose();
                onConnectClick?.();
              }}
              className="w-full bg-primary text-primary-foreground font-semibold text-sm rounded-lg py-2.5 hover:opacity-90 transition-opacity"
            >
              + Connect Account
            </button>
          </div>
        )}

        {/* Collapse toggle — desktop only */}
        <button
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          className={`hidden lg:flex mt-auto w-full items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-primary/5 hover:text-foreground transition-colors ${whenCollapsed("lg:justify-center")}`}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} className="flex-shrink-0" />
          ) : (
            <PanelLeftClose size={18} className="flex-shrink-0" />
          )}
          <span className={whenCollapsed("lg:sr-only")}>
            {collapsed ? "Expand sidebar" : "Collapse sidebar"}
          </span>
        </button>

        {/* User block: avatar above sign-out when collapsed */}
        <div className={`mt-auto lg:mt-0 flex items-center justify-between pt-6 ${whenCollapsed("lg:flex-col lg:gap-3")}`}>
          {loading ? null : isGuest ? (
            <>
              <span className={`text-sm font-medium text-foreground ${whenCollapsed("lg:sr-only")}`}>Guest</span>
              <button
                onClick={() => navigate(signInPath(location.pathname))}
                className={`bg-primary text-primary-foreground rounded-lg px-3 py-1.5 text-xs font-semibold hover:opacity-90 transition-opacity ${whenCollapsed("lg:px-2")}`}
              >
                {collapsed && <LogIn size={16} className="hidden lg:block" />}
                <span className={whenCollapsed("lg:sr-only")}>Sign in</span>
              </button>
            </>
          ) : (
          <>
          <div className="flex items-center gap-2">
            {/* Avatar */}
            <Avatar className="w-8 h-8">
              <AvatarImage
                src={profile?.avatar_url ?? undefined}
                alt=""
                referrerPolicy="no-referrer"
                className="object-cover"
              />
              <AvatarFallback className="bg-primary text-primary-foreground text-xs font-medium">
                {getInitials(profile?.full_name ?? profile?.email ?? null)}
              </AvatarFallback>
            </Avatar>

            {/* Name */}
            <span className={`text-sm font-medium text-foreground truncate max-w-[100px] ${whenCollapsed("lg:sr-only")}`}>
              {profile?.full_name ?? profile?.email ?? "Account"}
            </span>
          </div>

          {/* Sign out button */}
          <button
            onClick={handleSignOut}
            aria-label="Sign out"
            className="text-muted-foreground hover:text-destructive transition-colors flex-shrink-0"
          >
            <LogOut size={16} />
          </button>
          </>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
};

export default Sidebar;
