import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Account } from "@/data/mockData";
import {
  deriveRates,
  sameMetrics,
  validateMetrics,
  type DemoMetrics,
  type MetricField,
} from "@/lib/demoMetrics";

interface AnalyzeMetricsDialogProps {
  // The dialog is open while an account is set.
  account: Account | null;
  savedMetrics: DemoMetrics | null;
  // True while the session check is still running; Run waits for it.
  runDisabled: boolean;
  onClose: () => void;
  // null means the values are back to the demo values.
  onEdit: (accountId: number, metrics: DemoMetrics | null) => void;
  onRun: (account: Account, metrics: DemoMetrics) => void;
}

const FIELDS: ReadonlyArray<{ field: MetricField; label: string; inputMode: "decimal" | "numeric" }> = [
  { field: "spend", label: "Spend ($)", inputMode: "decimal" },
  { field: "impressions", label: "Impressions", inputMode: "numeric" },
  { field: "clicks", label: "Clicks", inputMode: "numeric" },
  { field: "conversions", label: "Conversions", inputMode: "numeric" },
];

type FieldValues = Record<MetricField, string>;

const demoOf = (account: Account): DemoMetrics => ({
  spend: account.spend,
  impressions: account.impressions,
  clicks: account.clicks,
  conversions: account.conversions,
});

const toValues = (metrics: DemoMetrics): FieldValues => ({
  spend: String(metrics.spend),
  impressions: String(metrics.impressions),
  clicks: String(metrics.clicks),
  conversions: String(metrics.conversions),
});

const MetricsForm = ({
  account,
  savedMetrics,
  runDisabled,
  onEdit,
  onRun,
}: Omit<AnalyzeMetricsDialogProps, "account" | "onClose"> & { account: Account }) => {
  const demo = demoOf(account);
  const [values, setValues] = useState<FieldValues>(() => toValues(savedMetrics ?? demo));
  const result = validateMetrics(values);
  const errors = "errors" in result ? result.errors : {};
  const rates = deriveRates(result.ok ? result.metrics : null);
  const edited = result.ok ? !sameMetrics(result.metrics, demo) : true;

  const handleChange = (field: MetricField, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    const checked = validateMetrics(next);
    // Only valid values are kept; an invalid field keeps the last valid save.
    if (checked.ok) onEdit(account.id, sameMetrics(checked.metrics, demo) ? null : checked.metrics);
  };

  const handleReset = () => {
    setValues(toValues(demo));
    onEdit(account.id, null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (result.ok && !runDisabled) onRun(account, result.metrics);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <DialogHeader>
        <DialogTitle>Analyze {account.account}</DialogTitle>
        <DialogDescription>
          {account.platform} · Demo numbers. Edit them to see how the AI responds. Nothing is saved; edits stay in this browser tab.
        </DialogDescription>
      </DialogHeader>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FIELDS.map(({ field, label, inputMode }) => {
          const id = `metric-${field}`;
          const error = errors[field];
          return (
            <div key={field} className="space-y-1.5">
              <Label htmlFor={id}>{label}</Label>
              <Input
                id={id}
                type="text"
                inputMode={inputMode}
                autoComplete="off"
                value={values[field]}
                onChange={(event) => handleChange(field, event.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
              />
              {error && (
                <p id={`${id}-error`} className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-3 text-center">
        {[
          ["CTR", rates.ctr],
          ["CPC", rates.cpc],
          ["Conv. rate", rates.conversionRate],
        ].map(([term, value]) => (
          <div key={term}>
            <dt className="text-xs text-muted-foreground">{term}</dt>
            <dd className="text-sm font-semibold text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-4 text-xs text-muted-foreground">It uses a real AI model and is limited per account.</p>

      <DialogFooter className="mt-4 gap-2 sm:gap-0">
        <Button type="button" variant="ghost" onClick={handleReset} disabled={!edited}>
          Reset to demo values
        </Button>
        <Button type="submit" disabled={!result.ok || runDisabled}>
          Run analysis
        </Button>
      </DialogFooter>
    </form>
  );
};

// Lets a visitor adjust an account's demo metrics before running AI analysis.
const AnalyzeMetricsDialog = ({ account, onClose, ...formProps }: AnalyzeMetricsDialogProps) => (
  <Dialog open={account !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      {account && <MetricsForm key={account.id} account={account} {...formProps} />}
    </DialogContent>
  </Dialog>
);

export default AnalyzeMetricsDialog;
