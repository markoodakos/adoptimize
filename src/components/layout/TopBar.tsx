import { useState, useEffect } from "react";
import { Search, Bell, Sun, Moon, Menu, HelpCircle, Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface TopBarProps {
  onMenuClick: () => void;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  unreadCount?: number;
  onBellClick?: () => void;
  onConnectClick?: () => void;
  onSupportClick?: () => void;
  currentRoute?: string;
}

const TopBar = ({ onMenuClick, searchQuery = "", onSearchChange, unreadCount = 0, onBellClick, onConnectClick, onSupportClick, currentRoute = "/dashboard" }: TopBarProps) => {
  const [isDark, setIsDark] = useState(false);
  const [searchTooltip, setSearchTooltip] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("adoptimize-theme");
    setIsDark(stored === "dark");
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("adoptimize-theme", next ? "dark" : "light");
  };

  const isReadOnly = currentRoute === "/campaigns" || currentRoute === "/analytics" || currentRoute === "/ad-accounts";
  const isHidden = currentRoute === "/settings";

  return (
    <>
    <header className="sticky top-0 z-10 h-16 bg-background border-b border-border border-b-neutral-100 dark:border-b-neutral-800 px-6 flex items-center gap-2 w-full">
      {/* 1. Hamburger — mobile only */}
      <button
        onClick={onMenuClick}
        className="block lg:hidden p-1.5 rounded-md text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors flex-shrink-0"
      >
        <Menu size={20} />
      </button>

      {/* 2. Search */}
      {!isHidden && (
        <div className="relative hidden min-[420px]:flex min-[420px]:w-full md:w-[180px] lg:w-[280px]">
          <div className="relative w-full">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              placeholder="Search anything..."
              className="pl-8 bg-card border-border rounded-btn text-sm"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              readOnly={isReadOnly}
              onFocus={() => {
                if (isReadOnly) setSearchTooltip(true);
              }}
              onBlur={() => setSearchTooltip(false)}
            />
            {searchTooltip && isReadOnly && (
              <div
                className="absolute top-full left-0 mt-2 z-50 px-3 py-1.5 rounded-full text-xs font-medium text-white animate-in fade-in duration-150 whitespace-nowrap"
                style={{ background: "#0a1a1a", border: "1px solid #00454A" }}
              >
                {currentRoute === "/campaigns"
                  ? "Connect an account to search campaigns"
                  : currentRoute === "/ad-accounts"
                    ? "Connect an account to search ad accounts"
                    : "Connect an account to search analytics"}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Right group */}
      <div className="ml-auto flex items-center gap-2 lg:gap-4">
        {/* 3. Support */}
        <button onClick={onSupportClick} className="flex items-center gap-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors">
          <HelpCircle size={18} />
          <span className="hidden lg:inline text-sm">Support</span>
        </button>

        {/* 4. Bell */}
        <button
          onClick={onBellClick}
          className="relative p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center bg-accent text-accent-foreground"
            >
              {unreadCount}
            </span>
          )}
        </button>

        {/* 5. Theme toggle */}
        <button
          onClick={toggleTheme}
          className="text-foreground/60 hover:text-foreground transition-colors"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* Connect Account — hidden below lg */}
        <Button
          onClick={onConnectClick}
          className="hidden lg:flex bg-nearblack text-offwhite hover:bg-[hsl(var(--color-teal))] dark:hover:opacity-90 transition-colors duration-150 rounded-pill text-sm font-medium px-4 py-2"
        >
          + Connect Account
        </Button>
      </div>
    </header>
    {/* Demo data notice: TopBar is rendered by every dashboard page, so this shows on all of them */}
    <div className="px-4 pt-3 sm:px-6 lg:px-8">
      <Alert
        role="note"
        className="flex items-center gap-2 rounded-xl border-primary/20 bg-primary/5 px-3 py-2 [&>svg]:static [&>svg]:text-primary [&>svg~*]:pl-0 [&>svg+div]:translate-y-0"
      >
        <Info size={14} className="flex-shrink-0" />
        <AlertDescription className="text-xs text-foreground/80">
          Demo data: figures are sample values. AI analysis is real.
        </AlertDescription>
      </Alert>
    </div>
    </>
  );
};

export default TopBar;
