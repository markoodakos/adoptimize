import { useRef, useState } from "react";
import { useLocation } from "react-router";
import { Facebook, Instagram, Youtube, Loader2, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { accounts, type Account } from "@/data/mockData";
import { useSession } from "@/hooks/useSession";
import {
  ctrPercent,
  formatSpend,
  loadEdits,
  storeEdits,
  validateMetrics,
  type DemoMetrics,
  type SavedEdits,
} from "@/lib/demoMetrics";
import GuestAnalyzeDialog from "@/components/dashboard/GuestAnalyzeDialog";
import AnalyzeMetricsDialog from "@/components/dashboard/AnalyzeMetricsDialog";

interface AdAccountsTableProps {
  searchQuery: string;
  onConnectClick?: () => void;
  // The /ad-accounts page has its own heading, so it hides this one.
  hideHeader?: boolean;
}

const platformIcon = (platform: Account["platform"]) => {
  switch (platform) {
    case "Facebook": return <Facebook size={14} />;
    case "Instagram": return <Instagram size={14} />;
    case "YouTube": return <Youtube size={14} />;
  }
};

const ctrPill = (ctr: number) => {
  let classes = "rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-medium inline-block";
  if (ctr > 3) classes += " bg-success/15 text-success";
  else if (ctr >= 1) classes += " bg-warning/15 text-warning";
  else classes += " bg-destructive/15 text-destructive";
  return <span className={classes}>{ctr}%</span>;
};

const statusPill = (status: Account["status"]) => {
  const base = "rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-medium inline-block";
  const color = status === "Active" ? "bg-success/15 text-success" : "bg-warning/15 text-warning";
  return <span className={`${base} ${color}`}>{status}</span>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAnalyzeSuccess(value: unknown): value is { success: true; recommendations: string } {
  return isRecord(value) && value.success === true && typeof value.recommendations === "string" && value.recommendations.trim().length > 0;
}

async function readInvokeFailure(error: unknown): Promise<{ status: number; body: Record<string, unknown> | null }> {
  if (!isRecord(error) || !(error.context instanceof Response)) {
    return { status: 0, body: null };
  }
  try {
    const parsed: unknown = await error.context.json();
    return { status: error.context.status, body: isRecord(parsed) ? parsed : null };
  } catch {
    return { status: error.context.status, body: null };
  }
}

function quotaMessage(body: Record<string, unknown> | null): string {
  const retryAfter = body?.retry_after_seconds;
  const retry = typeof retryAfter === "number" && Number.isInteger(retryAfter) && retryAfter > 0
    ? retryAfter
    : null;
  if (body?.reason === "cooldown") {
    return retry ? `Please wait ${retry} seconds before analyzing again.` : "Please wait a minute before analyzing again.";
  }
  if (body?.reason === "user_daily_limit") {
    return "Daily analysis limit reached. Try again tomorrow.";
  }
  if (body?.reason === "global_daily_limit") {
    return "Analysis is temporarily unavailable because today's limit was reached.";
  }
  return "Analysis limit reached. Try again later.";
}

const AdAccountsTable = ({ searchQuery, onConnectClick, hideHeader = false }: AdAccountsTableProps) => {
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);
  const [modal, setModal] = useState<{ accountName: string; content: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const analyzeInFlight = useRef(false);
  const { loading: sessionLoading, isGuest } = useSession();
  const [guestPromptOpen, setGuestPromptOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  // Edited demo metrics per account id, kept in this tab's sessionStorage.
  const [edits, setEdits] = useState<SavedEdits>(loadEdits);
  const { pathname } = useLocation();

  const { toast } = useToast();

  const filteredAccounts = accounts.filter((account) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      account.platform.toLowerCase().includes(q) ||
      account.account.toLowerCase().includes(q)
    );
  });

  const handleCopy = async () => {
    if (!modal) return;
    await navigator.clipboard.writeText(modal.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };


  const handleEdit = (accountId: number, metrics: DemoMetrics | null) => {
    const next = { ...edits };
    if (metrics) next[accountId] = metrics;
    else delete next[accountId];
    setEdits(next);
    storeEdits(next);
  };

  const handleRun = (account: Account, metrics: DemoMetrics) => {
    if (sessionLoading) return;
    setEditingAccount(null);
    // Guests get a sign-in prompt; their edits are already saved for this tab.
    if (isGuest) {
      setGuestPromptOpen(true);
      return;
    }
    void handleAnalyze(account, metrics);
  };

  const handleAnalyze = async (account: Account, metrics: DemoMetrics) => {
    // Nothing below (Supabase or the edge function) runs for a guest.
    if (sessionLoading || isGuest) return;
    if (analyzeInFlight.current) return;
    analyzeInFlight.current = true;
    setAnalyzingId(account.id);

    try {
      const checked = validateMetrics(metrics);
      if (!checked.ok) {
        toast({ title: "Analysis failed", description: "Please try again.", variant: "destructive" });
        return;
      }

      const { data: initialSession } = await supabase.auth.getSession();
      const hadSession = Boolean(initialSession.session?.access_token);
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const user = userData.user;

      if (userError || !user || user.is_anonymous || !accessToken) {
        toast({
          title: hadSession && !user?.is_anonymous ? "Session expired" : "Sign in required",
          description: hadSession && !user?.is_anonymous
            ? "Sign in again to analyze an account."
            : "Sign in to analyze an account.",
          variant: "destructive",
        });
        return;
      }

      const { data, error } = await supabase.functions.invoke("analyze-ad-account", {
        headers: { Authorization: `Bearer ${accessToken}` },
        body: {
          accountName: account.account,
          platform: account.platform,
          spend: checked.metrics.spend,
          impressions: checked.metrics.impressions,
          clicks: checked.metrics.clicks,
          conversions: checked.metrics.conversions,
        },
      });

      if (error) {
        const failure = await readInvokeFailure(error);
        if (failure.status === 401) {
          toast({
            title: "Session expired",
            description: "Sign in again to analyze an account.",
            variant: "destructive",
          });
          return;
        }
        if (failure.status === 429) {
          toast({
            title: "Analysis limit reached",
            description: quotaMessage(failure.body),
            variant: "destructive",
          });
          return;
        }
        toast({ title: "Analysis failed", description: "Please try again.", variant: "destructive" });
        return;
      }

      if (!isAnalyzeSuccess(data)) {
        toast({ title: "Analysis failed", description: "Please try again.", variant: "destructive" });
        return;
      }

      setModal({ accountName: account.account, content: data.recommendations });
    } catch {
      toast({ title: "Analysis failed", description: "Please try again.", variant: "destructive" });
    } finally {
      analyzeInFlight.current = false;
      setAnalyzingId(null);
    }
  };

  return (
    <div>
      {/* Section Header */}
      {!hideHeader && <div className="flex justify-between items-center mb-4">
        <h2 className="font-bold text-lg text-neutral-900 dark:text-neutral-100">Ad Accounts</h2>
        <button onClick={onConnectClick} className="bg-[hsl(var(--color-teal))] text-[hsl(var(--color-lime))] rounded-lg px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer">
          + Connect Account
        </button>
      </div>}

      {/* Table Card */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800 w-full overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="min-w-[640px] w-full">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-100 dark:border-neutral-800">
                {["Platform", "Account", "Campaigns", "Spend", "CTR", "Status", "Actions"].map((h) => (
                  <th key={h} className={`text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide px-4 py-3 text-left${h === "Actions" ? " min-w-[100px]" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-neutral-400 dark:text-neutral-500">
                    No accounts found matching your search.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((account, index) => (
                <tr
                  key={account.id}
                  className={`
                    ${index % 2 === 0 ? "bg-neutral-50 dark:bg-neutral-800/40" : "bg-white dark:bg-neutral-900"}
                    hover:bg-neutral-100 dark:hover:bg-neutral-800/70
                    ${index === filteredAccounts.length - 1 ? "border-b-0" : "border-b border-neutral-100 dark:border-neutral-800"}
                    transition-colors duration-150
                  `}
                >
                  <td className="px-4 py-3 text-sm text-neutral-700 dark:text-neutral-300">
                    <div className="flex items-center gap-2">
                      <span className="bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-md">{platformIcon(account.platform)}</span>
                      <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{account.platform}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-neutral-700 dark:text-neutral-300">
                    <span>{account.account}</span>
                    {edits[account.id] && (
                      <span className="ml-2 rounded-[var(--radius-pill)] bg-[hsl(var(--color-teal))]/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[hsl(var(--color-teal))] dark:bg-[hsl(var(--color-lime))]/15 dark:text-[hsl(var(--color-lime))]">
                        Edited
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-neutral-700 dark:text-neutral-300">{account.campaigns}</td>
                  <td className="px-4 py-3 text-sm font-medium text-neutral-900 dark:text-neutral-100">{formatSpend(account.spend)}</td>
                  <td className="px-4 py-3 text-sm">{ctrPill(ctrPercent(account))}</td>
                  <td className="px-4 py-3 text-sm">{statusPill(account.status)}</td>
                  <td className="px-4 py-3 text-sm min-w-[100px]">
                    <button
                      onClick={() => setEditingAccount(account)}
                      disabled={analyzingId !== null}
                      className="border border-[hsl(var(--color-teal))] text-[hsl(var(--color-teal))] hover:bg-[hsl(var(--color-teal))] hover:text-[hsl(var(--color-lime))] rounded-lg px-3 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 min-w-[90px] justify-center"
                    >
                      {analyzingId === account.id ? (
                        <>
                          <Loader2 size={12} className="animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        "Analyze"
                      )}
                    </button>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnalyzeMetricsDialog
        account={editingAccount}
        savedMetrics={editingAccount ? edits[editingAccount.id] ?? null : null}
        runDisabled={sessionLoading}
        onClose={() => setEditingAccount(null)}
        onEdit={handleEdit}
        onRun={handleRun}
      />

      {/* Sign-in returns to this page; saved edits are restored from sessionStorage. */}
      <GuestAnalyzeDialog open={guestPromptOpen} onOpenChange={setGuestPromptOpen} next={pathname} />

      {/* Modal */}
      {modal && (
        <>
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModal(null)} />
            <div
              className="relative z-10 w-full max-w-lg mx-4 rounded-2xl bg-[hsl(var(--color-teal))] text-white shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
                <h3 className="text-base font-semibold">
                  AI Recommendations — {modal.accountName}
                </h3>
                <button onClick={() => setModal(null)} className="text-white/50 hover:text-white/90 transition-colors cursor-pointer">
                  <X size={18} />
                </button>
              </div>
              <div className="px-6 py-5 max-h-[60vh] overflow-y-auto space-y-2 text-sm leading-relaxed text-white/90">
                {modal.content.split("\n").map((line, i) => {
                  const isNumbered = /^\d+\./.test(line.trim());
                  return (
                    <p key={i} className={isNumbered ? "font-medium text-[hsl(var(--color-lime))]" : ""}>
                      {line}
                    </p>
                  );
                })}
              </div>
              <div className="px-6 py-4 border-t flex justify-end gap-3" style={{ borderColor: "#00454A" }}>
                <button
                  onClick={handleCopy}
                  className="text-sm px-4 py-2 rounded-lg font-medium transition-opacity hover:opacity-80"
                  style={{ background: "#ECFBA9", color: "#00454A" }}
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
                <button
                  onClick={() => setModal(null)}
                  className="text-sm px-4 py-2 rounded-lg font-medium transition-opacity hover:opacity-80"
                  style={{ background: "#00454A", color: "#ECFBA9" }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AdAccountsTable;
