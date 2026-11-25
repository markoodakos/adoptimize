import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff } from "lucide-react";
import AuthLayout from "@/components/auth/AuthLayout";

type LinkStatus = "checking" | "ready" | "invalid";

// Supabase reports a bad or expired recovery link in the URL hash,
// e.g. #error=access_denied&error_code=otp_expired
const hashHasError = () => {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return params.has("error") || params.has("error_code");
};

const isSessionMissing = (error: { name?: string; message?: string }) =>
  error.name === "AuthSessionMissingError" || /auth session missing/i.test(error.message ?? "");

const inputClass =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const ResetPasswordPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [status, setStatus] = useState<LinkStatus>(() => (hashHasError() ? "invalid" : "checking"));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    // An error hash already set the status to "invalid" on first render.
    if (hashHasError()) return;

    let cancelled = false;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" && !cancelled) setStatus("ready");
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      // Don't downgrade to invalid if PASSWORD_RECOVERY already marked the page ready.
      setStatus((current) => (session ? "ready" : current === "ready" ? "ready" : "invalid"));
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      setLoading(false);
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      if (isSessionMissing(error)) {
        setStatus("invalid");
      } else {
        setError(error.message);
      }
      setLoading(false);
      return;
    }
    toast({ title: "Password updated" });
    navigate("/dashboard", { replace: true });
  };

  const signInFooter = (
    <p className="mt-6 text-center text-sm text-muted-foreground">
      Remember your password?{" "}
      <Link to="/login" className="text-primary font-medium hover:underline">
        Sign in
      </Link>
    </p>
  );

  if (status === "checking") {
    return (
      <AuthLayout>
        <p className="text-sm text-muted-foreground" role="status">
          Checking your link…
        </p>
      </AuthLayout>
    );
  }

  if (status === "invalid") {
    return (
      <AuthLayout>
        <h2 className="text-2xl font-bold text-foreground">Link invalid or expired</h2>
        <p className="text-sm text-muted-foreground mt-1 mb-8">
          This password reset link can&apos;t be used anymore. Request a new one to continue.
        </p>
        <Link
          to="/forgot-password"
          className="flex items-center justify-center w-full h-10 rounded-md bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors"
        >
          Request a new link
        </Link>
        {signInFooter}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <h2 className="text-2xl font-bold text-foreground">Set new password</h2>
      <p className="text-sm text-muted-foreground mt-1 mb-8">
        Choose a strong password for your account
      </p>

      <form onSubmit={handleSubmit}>
        <div className="flex flex-col gap-5">
          {/* New password */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-password" className="text-sm font-medium text-foreground">
              New password
            </label>
            <div className="relative">
              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Confirm password */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-password" className="text-sm font-medium text-foreground">
              Confirm new password
            </label>
            <input
              id="confirm-password"
              type="password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {error && <p className="text-sm text-destructive mt-4">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full h-10 rounded-md bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          {loading ? "Updating…" : "Update password"}
        </button>
      </form>

      {signInFooter}
    </AuthLayout>
  );
};

export default ResetPasswordPage;
