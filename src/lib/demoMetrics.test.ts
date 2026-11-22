import {
  ctrPercent,
  DEMO_METRICS_KEY,
  deriveRates,
  formatSpend,
  loadEdits,
  storeEdits,
  validateMetrics,
} from "./demoMetrics";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const valid = { spend: 4200, impressions: 100_000, clicks: 4_200, conversions: 168 };

describe("validateMetrics", () => {
  it("accepts numbers and typed strings within the limits", () => {
    expect(validateMetrics(valid)).toEqual({ ok: true, metrics: valid });
    expect(validateMetrics({ spend: " 12.5 ", impressions: "10", clicks: "10", conversions: "0" })).toEqual({
      ok: true,
      metrics: { spend: 12.5, impressions: 10, clicks: 10, conversions: 0 },
    });
    expect(validateMetrics({ spend: "0", impressions: "0", clicks: "0", conversions: "0" }).ok).toBe(true);
    expect(validateMetrics({ spend: "10000000", impressions: "100000000", clicks: "1", conversions: "1" }).ok).toBe(true);
    expect(validateMetrics({ spend: 0.29, impressions: 1, clicks: 1, conversions: 1 }).ok).toBe(true);
  });

  it("rejects empty, non-numeric and out-of-range spend", () => {
    const errorFor = (spend: unknown) => {
      const result = validateMetrics({ ...valid, spend });
      return "errors" in result ? result.errors.spend : null;
    };
    expect(errorFor("")).toBe("Enter spend.");
    expect(errorFor(undefined)).toBe("Enter spend.");
    expect(errorFor("abc")).toBe("Use a number with up to 2 decimals.");
    expect(errorFor("1.234")).toBe("Use a number with up to 2 decimals.");
    expect(errorFor("-1")).toBe("Use a number with up to 2 decimals.");
    expect(errorFor("1e3")).toBe("Use a number with up to 2 decimals.");
    expect(errorFor(Number.NaN)).toBe("Use a number with up to 2 decimals.");
    expect(errorFor(Number.POSITIVE_INFINITY)).toBe("Use a number with up to 2 decimals.");
    expect(errorFor(1e-7)).toBe("Use a number with up to 2 decimals.");
    expect(errorFor("10000000.01")).toBe("Spend must be between 0 and 10,000,000.");
  });

  it("requires whole numbers for impressions, clicks and conversions", () => {
    const result = validateMetrics({ spend: 1, impressions: "1.5", clicks: "", conversions: "x" });
    expect(result).toEqual({
      ok: false,
      errors: {
        impressions: "Use a whole number.",
        clicks: "Enter clicks.",
        conversions: "Use a whole number.",
      },
    });
    const tooMany = validateMetrics({ ...valid, impressions: 100_000_001 });
    expect("errors" in tooMany ? tooMany.errors.impressions : null).toBe("Must be between 0 and 100,000,000.");
  });

  it("keeps clicks within impressions and conversions within clicks", () => {
    const clicks = validateMetrics({ ...valid, impressions: 10, clicks: 11, conversions: 1 });
    expect(clicks).toEqual({ ok: false, errors: { clicks: "Clicks can't be more than impressions." } });
    const conversions = validateMetrics({ ...valid, clicks: 10, conversions: 11 });
    expect(conversions).toEqual({ ok: false, errors: { conversions: "Conversions can't be more than clicks." } });
    expect(validateMetrics({ ...valid, impressions: 10, clicks: 10, conversions: 10 }).ok).toBe(true);
  });
});

describe("display helpers", () => {
  it("formats spend the way the tables always showed it", () => {
    expect(formatSpend(4200)).toBe("$4,200");
    expect(formatSpend(900)).toBe("$900");
    expect(formatSpend(1234.5)).toBe("$1,234.5");
  });

  it("derives CTR, CPC and conversion rate, with a dash for zero denominators", () => {
    expect(ctrPercent({ clicks: 3_720, impressions: 120_000 })).toBe(3.1);
    expect(ctrPercent({ clicks: 0, impressions: 0 })).toBe(0);
    expect(deriveRates(valid)).toEqual({ ctr: "4.20%", cpc: "$1.00", conversionRate: "4.00%" });
    expect(deriveRates({ spend: 5, impressions: 0, clicks: 0, conversions: 0 })).toEqual({
      ctr: "—",
      cpc: "—",
      conversionRate: "—",
    });
    expect(deriveRates(null)).toEqual({ ctr: "—", cpc: "—", conversionRate: "—" });
  });
});

describe("saved edits", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("round-trips edits per account id and removes the entry when empty", () => {
    storeEdits({ 2: valid });
    expect(JSON.parse(sessionStorage.getItem(DEMO_METRICS_KEY) ?? "null")).toEqual({ 2: valid });
    expect(loadEdits()).toEqual({ 2: valid });
    storeEdits({});
    expect(sessionStorage.getItem(DEMO_METRICS_KEY)).toBeNull();
    expect(loadEdits()).toEqual({});
  });

  it("returns nothing for bad JSON or a non-object", () => {
    sessionStorage.setItem(DEMO_METRICS_KEY, "{not json");
    expect(loadEdits()).toEqual({});
    sessionStorage.setItem(DEMO_METRICS_KEY, "[1,2]");
    expect(loadEdits()).toEqual({});
  });

  it("drops invalid entries and keeps the valid ones", () => {
    sessionStorage.setItem(
      DEMO_METRICS_KEY,
      JSON.stringify({
        1: valid,
        2: { ...valid, clicks: 200_000 },
        3: { ...valid, spend: "4200" },
        4: { ...valid, spend: -1 },
        5: "nope",
        abc: valid,
        0: valid,
      }),
    );
    expect(loadEdits()).toEqual({ 1: valid });
  });

  it("never throws when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadEdits()).toEqual({});
    expect(() => storeEdits({ 1: valid })).not.toThrow();
    expect(() => storeEdits({})).not.toThrow();
  });
});
