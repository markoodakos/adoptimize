import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import AuthLayout from "@/components/auth/AuthLayout";
import { supabase } from "@/integrations/supabase/client";
import { clearOAuthReturn, safeNext, saveOAuthReturn, signInPath } from "@/lib/returnTo";

// The email-signup confirmation link returns here (see emailConfirmRedirect). An
// expired or used link arrives as e.g. #error=access_denied&error_code=otp_expired;
// supabase-js has already read the URL by the time this page renders.
const hashHasLinkError = () => {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return params.has("error") || params.has("error_code");
};

const LoginPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get("next"));
  const [checking, setChecking] = useState(true);
  const [linkError] = useState(hashHasLinkError);

  useEffect(() => {
    // Drop the error from the address so a refresh doesn't show the notice again.
    if (!linkError) return;
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, "", pathname + search);
  }, [linkError]);

  useEffect(() => {
    supabase.auth.getSession().then(
      ({ data: { session } }) => {
        if (session) {
          navigate(next, { replace: true });
        } else {
          setChecking(false);
        }
      }
    );
  }, []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (checking) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      setError(error.message);
    } else {
      clearOAuthReturn();
      navigate(next);
    }
    setLoading(false);
  };

  const handleGoogle = async () => {
    // redirectTo stays /dashboard (on the Supabase allow-list); ProtectedRoute
    // then forwards to the saved page.
    saveOAuthReturn(next);
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + "/dashboard",
        queryParams: {
          prompt: "select_account",
        },
      },
    });
  };

  return (
    <AuthLayout>

      <h2 className="text-2xl font-bold text-foreground">Welcome back</h2>
      <p className="text-sm text-muted-foreground mt-1 mb-8">
        Sign in to your AdOptimize account
      </p>

      {linkError && (
        <p
          role="alert"
          className="-mt-4 mb-6 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground"
        >
          This confirmation link has expired or was already used. If you&apos;ve confirmed your
          email, sign in below; otherwise sign up again.
        </p>
      )}

      <form onSubmit={handleSubmit}>
        <div className="flex flex-col gap-5">
          {/* Email */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground">Email</label>
            <input
              type="email"
              placeholder="you@agency.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>

          {/* Password */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Forgot password */}
          <Link to="/forgot-password" className="text-sm text-primary hover:underline self-end -mt-2">
            Forgot password?
          </Link>
        </div>

        {/* Error */}
        {error && (
          <p className="text-sm text-destructive mt-4">{error}</p>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full h-10 rounded-md bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      {/* Divider */}
      <div className="my-6 flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground">or continue with</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      {/* Google */}
      <button
        type="button"
        onClick={handleGoogle}
        className="w-full h-10 rounded-md border border-input bg-background text-foreground font-medium text-sm hover:bg-accent/50 transition-colors flex items-center justify-center gap-2"
      >
        <svg width="18" height="18" viewBox="0 0 48 48">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.003 24.003 0 0 0 0 21.56l7.98-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Continue with Google
      </button>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Read how we handle your data in our{" "}
        <Link
          to="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Privacy Policy
        </Link>
        .
      </p>

      {/* Signup link */}
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link to={signInPath(next, "/signup")} className="text-primary font-medium hover:underline">
          Sign up
        </Link>
      </p>
    </AuthLayout>
  );
};

export default LoginPage;
