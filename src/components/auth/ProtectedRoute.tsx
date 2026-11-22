import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useSession } from "@/hooks/useSession";
import { clearOAuthReturn, peekOAuthReturn, signInPath } from "@/lib/returnTo";

const ProtectedRoute = ({
  children,
  allowGuest = false,
}: {
  children: React.ReactNode;
  // Guests (no session) may view this page with demo data.
  allowGuest?: boolean;
}) => {
  const { session, loading } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [returnTo, setReturnTo] = useState(() => peekOAuthReturn());

  // After Google sign-in the user lands on /dashboard; send them back to the
  // page they started from, once.
  useEffect(() => {
    if (!session || !returnTo) return;
    clearOAuthReturn();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot consume of the saved OAuth return path, runs once after sign-in
    setReturnTo(null);
    if (returnTo !== location.pathname) navigate(returnTo, { replace: true });
  }, [session, returnTo, location.pathname, navigate]);

  if (loading) return null;
  if (!session) {
    return allowGuest ? <>{children}</> : <Navigate to={signInPath(location.pathname)} replace />;
  }
  if (returnTo && returnTo !== location.pathname) return null;
  return <>{children}</>;
};

export default ProtectedRoute;
