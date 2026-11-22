// Demo metrics a visitor can edit before running AI analysis. One validator is
// used by the dialog inputs and by sessionStorage, so both accept the same values.
// The limits sit well inside what the analyze-ad-account edge function accepts.

export interface DemoMetrics {
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
}

export type MetricField = keyof DemoMetrics;
export type MetricErrors = Partial<Record<MetricField, string>>;

export const METRIC_FIELDS: readonly MetricField[] = ["spend", "impressions", "clicks", "conversions"];
export const SPEND_MAX = 10_000_000;
export const IMPRESSIONS_MAX = 100_000_000;

const DECIMAL_2 = /^\d+(\.\d{1,2})?$/;
const WHOLE = /^\d+$/;

// Numbers are checked through their string form, so 1e-7 or 1e21 fail the same
// pattern a typed value would.
function asText(value: unknown): string | null {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NaN";
  if (typeof value === "string") return value.trim();
  return null;
}

function readSpend(value: unknown): number | string {
  const text = asText(value);
  if (!text) return "Enter spend.";
  if (!DECIMAL_2.test(text)) return "Use a number with up to 2 decimals.";
  const spend = Number(text);
  if (spend > SPEND_MAX) return "Spend must be between 0 and 10,000,000.";
  return spend;
}

function readWhole(value: unknown, max: number, label: string): number | string {
  const text = asText(value);
  if (!text) return `Enter ${label}.`;
  if (!WHOLE.test(text)) return "Use a whole number.";
  const count = Number(text);
  if (count > max) return `Must be between 0 and ${max.toLocaleString("en-US")}.`;
  return count;
}

export type MetricsResult =
  | { ok: true; metrics: DemoMetrics }
  | { ok: false; errors: MetricErrors };

export function validateMetrics(input: Record<MetricField, unknown>): MetricsResult {
  const errors: MetricErrors = {};
  const spend = readSpend(input.spend);
  const impressions = readWhole(input.impressions, IMPRESSIONS_MAX, "impressions");
  const clicks = readWhole(input.clicks, IMPRESSIONS_MAX, "clicks");
  const conversions = readWhole(input.conversions, IMPRESSIONS_MAX, "conversions");

  if (typeof spend === "string") errors.spend = spend;
  if (typeof impressions === "string") errors.impressions = impressions;
  if (typeof clicks === "string") errors.clicks = clicks;
  if (typeof conversions === "string") errors.conversions = conversions;

  if (typeof clicks === "number" && typeof impressions === "number" && clicks > impressions) {
    errors.clicks = "Clicks can't be more than impressions.";
  }
  if (typeof conversions === "number" && typeof clicks === "number" && conversions > clicks) {
    errors.conversions = "Conversions can't be more than clicks.";
  }

  if (
    Object.keys(errors).length > 0 ||
    typeof spend !== "number" ||
    typeof impressions !== "number" ||
    typeof clicks !== "number" ||
    typeof conversions !== "number"
  ) {
    return { ok: false, errors };
  }
  return { ok: true, metrics: { spend, impressions, clicks, conversions } };
}

export function sameMetrics(a: DemoMetrics, b: DemoMetrics): boolean {
  return METRIC_FIELDS.every((field) => a[field] === b[field]);
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatSpend(spend: number): string {
  return usd.format(spend);
}

// CTR as a percentage rounded to one decimal, as the tables show it.
export function ctrPercent(metrics: Pick<DemoMetrics, "clicks" | "impressions">): number {
  if (metrics.impressions === 0) return 0;
  return Math.round((metrics.clicks * 1000) / metrics.impressions) / 10;
}

export interface DerivedRates {
  ctr: string;
  cpc: string;
  conversionRate: string;
}

const NO_VALUE = "—";

function ratio(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  const value = numerator / denominator;
  return Number.isFinite(value) ? value : null;
}

export function deriveRates(metrics: DemoMetrics | null): DerivedRates {
  if (!metrics) return { ctr: NO_VALUE, cpc: NO_VALUE, conversionRate: NO_VALUE };
  const ctr = ratio(metrics.clicks * 100, metrics.impressions);
  const cpc = ratio(metrics.spend, metrics.clicks);
  const conversionRate = ratio(metrics.conversions * 100, metrics.clicks);
  return {
    ctr: ctr === null ? NO_VALUE : `${ctr.toFixed(2)}%`,
    cpc: cpc === null ? NO_VALUE : `$${cpc.toFixed(2)}`,
    conversionRate: conversionRate === null ? NO_VALUE : `${conversionRate.toFixed(2)}%`,
  };
}

// Edits per account id, kept for this browser tab only.
export const DEMO_METRICS_KEY = "adoptimize-demo-metrics";

export type SavedEdits = Record<number, DemoMetrics>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function loadEdits(): SavedEdits {
  try {
    const raw = sessionStorage.getItem(DEMO_METRICS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const edits: SavedEdits = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!/^[1-9]\d{0,8}$/.test(key) || !isRecord(value)) continue;
      const result = validateMetrics({
        spend: typeof value.spend === "number" ? value.spend : undefined,
        impressions: typeof value.impressions === "number" ? value.impressions : undefined,
        clicks: typeof value.clicks === "number" ? value.clicks : undefined,
        conversions: typeof value.conversions === "number" ? value.conversions : undefined,
      });
      if (result.ok) edits[Number(key)] = result.metrics;
    }
    return edits;
  } catch {
    return {};
  }
}

export function storeEdits(edits: SavedEdits): void {
  try {
    if (Object.keys(edits).length === 0) {
      sessionStorage.removeItem(DEMO_METRICS_KEY);
    } else {
      sessionStorage.setItem(DEMO_METRICS_KEY, JSON.stringify(edits));
    }
  } catch {
    // Storage can be unavailable (private mode, quota); edits then last until reload.
  }
}
