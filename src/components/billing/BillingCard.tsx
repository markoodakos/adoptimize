import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Loader2 } from "lucide-react";
import { useSession } from "@/hooks/useSession";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  BILLING_SUBSCRIPTION_COLUMNS,
  DEMO_PLANS_NOTE,
  goToStripe,
  pickCurrentSubscription,
  planLabel,
  requestBilling,
  statusLine,
  type BillingSubscription,
} from "@/lib/billing";

export const POLL_INTERVAL_MS = 2000;
export const POLL_LIMIT_MS = 30000;

type LoadState =
  | { status: "loading"; current: null }
  | { status: "error"; current: null }
  | { status: "ready"; current: BillingSubscription | null };

// A failed refresh keeps a plan that already loaded.
const merge = (prev: LoadState, next: LoadState): LoadState =>
  next.status === "error" && prev.status === "ready" ? prev : next;

// Settings → Billing. Reads the user's own rows (RLS: owner select only); the
// stripe-webhook function is the only writer. Plans unlock nothing in this demo.
const BillingCard = () => {
  const { session } = useSession();
  const userId = session?.user?.id ?? null;
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  // Back from a paid Checkout: the webhook may land a moment after the redirect.
  const [returnedFromCheckout] = useState(() => searchParams.get("billing") === "success");
  const [timedOut, setTimedOut] = useState(false);
  const [state, setState] = useState<LoadState>({ status: "loading", current: null });
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (searchParams.get("billing") === "success") setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const fetchState = useCallback(async (): Promise<LoadState> => {
    try {
      const { data, error } = await supabase
        .from("billing_subscriptions")
        .select(BILLING_SUBSCRIPTION_COLUMNS)
        .eq("user_id", userId ?? "")
        .order("updated_at", { ascending: false });
      if (error) return { status: "error", current: null };
      return { status: "ready", current: pickCurrentSubscription(data) };
    } catch {
      return { status: "error", current: null };
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    fetchState().then((next) => {
      if (live) setState((prev) => merge(prev, next));
    });
    return () => {
      live = false;
    };
  }, [userId, fetchState]);

  const awaitingWebhook = returnedFromCheckout && !timedOut && state.current === null;

  useEffect(() => {
    if (!awaitingWebhook || !userId) return;
    let live = true;
    const interval = setInterval(() => {
      fetchState().then((next) => {
        if (live) setState((prev) => merge(prev, next));
      });
    }, POLL_INTERVAL_MS);
    return () => {
      live = false;
      clearInterval(interval);
    };
  }, [awaitingWebhook, userId, fetchState]);

  useEffect(() => {
    if (!returnedFromCheckout) return;
    const timeout = setTimeout(() => setTimedOut(true), POLL_LIMIT_MS);
    return () => clearTimeout(timeout);
  }, [returnedFromCheckout]);

  const openPortal = async () => {
    if (opening) return;
    setOpening(true);
    const result = await requestBilling({ action: "portal" });
    if (result.ok) {
      // The page unloads; the button stays busy until then.
      goToStripe(result.url);
      return;
    }
    setOpening(false);
    if (result.reason === "unauthorized") {
      toast({ title: "Session expired", description: "Sign in again to manage billing.", variant: "destructive" });
    } else if (result.reason === "no_billing_account") {
      toast({ title: "No billing account yet", description: "Choose a plan on the pricing page first." });
    } else {
      toast({ title: "Couldn't open billing", description: "Please try again.", variant: "destructive" });
    }
  };

  const current = state.current;

  return (
    <div className="bg-card rounded-xl border border-border p-6" aria-busy={state.status === "loading" || awaitingWebhook}>
      <div className="flex items-center gap-2 mb-4">
        <h2 className="font-semibold text-base text-foreground">Billing</h2>
        <span className="text-[11px] font-medium uppercase tracking-wide rounded-full border border-border px-2 py-0.5 text-muted-foreground">
          Test mode
        </span>
      </div>

      <div className="flex justify-between items-center gap-4">
        <div role="status" aria-live="polite">
          {state.status === "loading" && !returnedFromCheckout ? (
            <p className="text-sm text-muted-foreground">Loading your plan…</p>
          ) : awaitingWebhook ? (
            <p className="text-sm text-foreground inline-flex items-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Updating your plan…
            </p>
          ) : returnedFromCheckout && current === null ? (
            <p className="text-sm text-muted-foreground">
              Stripe confirmed checkout; your plan will appear shortly. Refresh in a minute.
            </p>
          ) : state.status === "error" ? (
            <p className="text-sm text-muted-foreground">Couldn&apos;t load your plan. Refresh to try again.</p>
          ) : (
            <>
              <p className="text-sm font-medium text-foreground">{planLabel(current)}</p>
              <p className="text-xs text-muted-foreground">{statusLine(current)}</p>
            </>
          )}
        </div>

        {current ? (
          <button
            type="button"
            onClick={openPortal}
            disabled={opening}
            aria-busy={opening}
            className="shrink-0 inline-flex items-center gap-2 border border-border rounded-lg px-4 py-2 text-sm text-foreground hover:bg-accent transition-colors disabled:opacity-60"
          >
            {opening && <Loader2 size={14} className="animate-spin" />}
            {opening ? "Opening…" : "Manage billing"}
          </button>
        ) : state.status === "ready" && !awaitingWebhook ? (
          <Link
            to="/pricing"
            className="shrink-0 border border-border rounded-lg px-4 py-2 text-sm text-foreground hover:bg-accent transition-colors"
          >
            See plans
          </Link>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground mt-4">
        {DEMO_PLANS_NOTE} No real charges: Stripe runs in test mode.
      </p>
    </div>
  );
};

export default BillingCard;
