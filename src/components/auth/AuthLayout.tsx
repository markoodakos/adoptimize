import { useEffect, useState } from "react";
import logoDark from "@/assets/brand/adoptimize_logo_dark.svg";
import logoLight from "@/assets/brand/adoptimize_logo_light.svg";

interface AuthLayoutProps {
  children: React.ReactNode;
}

// Login, signup, forgot and reset password: logo and form, centered on the page background.
const AuthLayout = ({ children }: AuthLayoutProps) => {
  const [isDark, setIsDark] = useState(
    () => document.documentElement.classList.contains("dark")
  );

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
    <div className="min-h-screen flex items-center justify-center bg-background p-8">
      <div className="w-full max-w-[400px]">
        <img
          src={isDark ? logoDark : logoLight}
          alt="AdOptimize"
          className="h-8 w-auto object-contain mb-8"
        />
        {children}
      </div>
    </div>
  );
};

export default AuthLayout;
