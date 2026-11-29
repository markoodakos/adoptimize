import { pickCurrentSubscription, planLabel, statusLine, type BillingSubscription } from "./billing";

const sub = (overrides: Partial<BillingSubscription> = {}): BillingSubscription => ({
  stripe_subscription_id: "sub_1",
  plan: "pro",
  status: "active",
  cancel_at_period_end: false,
  cancel_at: null,
  current_period_end: "2026-12-29T10:00:00.000Z",
  updated_at: "2026-11-29T10:00:00.000Z",
  ...overrides,
});

describe("pickCurrentSubscription", () => {
  it("ignores ended subscriptions", () => {
    expect(pickCurrentSubscription([])).toBeNull();
    expect(pickCurrentSubscription(null)).toBeNull();
    expect(pickCurrentSubscription([sub({ status: "canceled" }), sub({ status: "incomplete_expired" })])).toBeNull();
  });

  it("picks the most recently updated current subscription", () => {
    const old = sub({ stripe_subscription_id: "sub_old", updated_at: "2026-11-01T00:00:00.000Z" });
    const recent = sub({ stripe_subscription_id: "sub_new", plan: "agency", updated_at: "2026-11-29T00:00:00.000Z" });
    const ended = sub({ stripe_subscription_id: "sub_end", status: "canceled", updated_at: "2026-11-30T00:00:00.000Z" });
    expect(pickCurrentSubscription([old, ended, recent])?.stripe_subscription_id).toBe("sub_new");
  });
});

describe("plan labels", () => {
  it("names the plan with a test marker", () => {
    expect(planLabel(null)).toBe("Starter (free)");
    expect(planLabel(sub())).toBe("Pro (test)");
    expect(planLabel(sub({ plan: "agency" }))).toBe("Agency (test)");
    expect(planLabel(sub({ plan: null }))).toBe("Unknown plan (test)");
  });

  it("describes the status", () => {
    expect(statusLine(sub())).toBe("Active · renews on 29 December 2026");
    expect(statusLine(sub({ cancel_at_period_end: true }))).toBe("Cancels on 29 December 2026");
    expect(statusLine(sub({ cancel_at: "2027-01-15T08:00:00.000Z" }))).toBe("Cancels on 15 January 2027");
    expect(statusLine(sub({ status: "trialing" }))).toBe("Trial · renews on 29 December 2026");
    expect(statusLine(sub({ status: "unpaid" }))).toBe("Payment past due");
    expect(statusLine(sub({ status: "paused" }))).toBe("Paused");
    expect(statusLine(sub({ current_period_end: null }))).toBe("Active");
  });
});
