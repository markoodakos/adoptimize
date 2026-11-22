import { accounts } from "./mockData";
import { ctrPercent, formatSpend, validateMetrics } from "@/lib/demoMetrics";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

describe("mock ad accounts", () => {
  it("still display the spend and CTR the tables showed before metrics were added", () => {
    expect(accounts.map((account) => formatSpend(account.spend))).toEqual(["$4,200", "$3,100", "$2,800", "$1,500", "$900"]);
    expect(accounts.map((account) => ctrPercent(account))).toEqual([4.2, 3.1, 1.8, 2.7, 0.9]);
  });

  it("are valid demo metrics with conversions below clicks", () => {
    for (const account of accounts) {
      expect(validateMetrics(account).ok).toBe(true);
      expect(account.conversions).toBeLessThan(account.clicks);
    }
  });
});
