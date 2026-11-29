import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import BillingCard, { POLL_INTERVAL_MS, POLL_LIMIT_MS } from "./BillingCard";
import { billingSubscriptionsQuery, subscription, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { getSession, onAuthStateChange, from, invoke, toast, goToStripe } = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
  invoke: vi.fn(),
  toast: vi.fn(),
  goToStripe: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
    },
    from: (...args: unknown[]) => from(...args),
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
  },
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));

vi.mock("@/lib/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/billing")>()),
  goToStripe: (url: string) => goToStripe(url),
}));

const PORTAL_URL = "https://billing.stripe.com/p/session/test_123";

const row = (overrides: Record<string, unknown> = {}) => ({
  stripe_subscription_id: "sub_1",
  plan: "pro",
  status: "active",
  cancel_at_period_end: false,
  cancel_at: null,
  current_period_end: "2026-12-29T10:00:00.000Z",
  updated_at: "2026-11-29T10:00:00.000Z",
  ...overrides,
});

const Probe = () => {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search}</p>;
};

const renderCard = async (entry = "/settings") => {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Probe />
      <Routes>
        <Route path="/settings" element={<BillingCard />} />
        <Route path="/pricing" element={<p>Pricing page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await act(async () => {});
};

const flush = () => act(async () => {});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  getSession.mockResolvedValue(userSession());
  onAuthStateChange.mockReturnValue(subscription());
});

describe("BillingCard plan display", () => {
  it("shows Starter and a link to the plans when there is no subscription", async () => {
    from.mockImplementation(billingSubscriptionsQuery([]));
    await renderCard();
    expect(screen.getByText("Starter (free)")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See plans" }).getAttribute("href")).toBe("/pricing");
    expect(screen.queryByRole("button", { name: "Manage billing" })).toBeNull();
    expect(screen.getByText("Test mode")).toBeTruthy();
    expect(from).toHaveBeenCalledWith("billing_subscriptions");
  });

  it("shows an active plan with its renewal date and Manage billing", async () => {
    from.mockImplementation(billingSubscriptionsQuery([row()]));
    await renderCard();
    expect(screen.getByText("Pro (test)")).toBeTruthy();
    expect(screen.getByText("Active · renews on 29 December 2026")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Manage billing" })).toBeTruthy();
  });

  it("shows cancellation, past-due and pending states", async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ plan: "agency", cancel_at_period_end: true }, "Cancels on 29 December 2026"],
      [{ status: "past_due" }, "Payment past due"],
      [{ status: "incomplete" }, "Payment pending"],
    ];
    for (const [overrides, text] of cases) {
      from.mockImplementation(billingSubscriptionsQuery([row(overrides)]));
      const { unmount } = render(
        <MemoryRouter initialEntries={["/settings"]}>
          <BillingCard />
        </MemoryRouter>,
      );
      await flush();
      expect(screen.getByText(text)).toBeTruthy();
      unmount();
    }
  });

  it("treats a canceled subscription as Starter and prefers the current one", async () => {
    from.mockImplementation(billingSubscriptionsQuery([row({ status: "canceled", stripe_subscription_id: "sub_old" })]));
    await renderCard();
    expect(screen.getByText("Starter (free)")).toBeTruthy();
  });

  it("says so when the plan can't be loaded", async () => {
    from.mockImplementation(billingSubscriptionsQuery([], { message: "boom" }));
    await renderCard();
    expect(screen.getByText("Couldn't load your plan. Refresh to try again.")).toBeTruthy();
  });
});

describe("BillingCard portal", () => {
  it("opens the Stripe portal with only the portal action", async () => {
    from.mockImplementation(billingSubscriptionsQuery([row()]));
    invoke.mockResolvedValue({ data: { url: PORTAL_URL }, error: null });
    await renderCard();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Manage billing" }));
    });
    expect(invoke).toHaveBeenCalledWith("billing", {
      method: "POST",
      headers: { Authorization: "Bearer user-access-token" },
      body: { action: "portal" },
    });
    expect(goToStripe).toHaveBeenCalledWith(PORTAL_URL);
  });

  it("never redirects to a URL that is not the Stripe portal", async () => {
    from.mockImplementation(billingSubscriptionsQuery([row()]));
    invoke.mockResolvedValue({ data: { url: "https://evil.example/portal" }, error: null });
    await renderCard();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Manage billing" }));
    });
    expect(goToStripe).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Couldn't open billing" }));
    expect(screen.getByRole("button", { name: "Manage billing" })).toBeTruthy();
  });
});

describe("BillingCard return from Checkout", () => {
  it("shows Updating… and polls until the webhook has stored the plan, then clears the query", async () => {
    vi.useFakeTimers();
    let rows: Record<string, unknown>[] = [];
    from.mockImplementation(billingSubscriptionsQuery(() => rows));
    await renderCard("/settings?billing=success");
    expect(screen.getByText("Updating your plan…")).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe("/settings");
    const callsBefore = from.mock.calls.length;

    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    expect(from.mock.calls.length).toBe(callsBefore + 1);
    expect(screen.getByText("Updating your plan…")).toBeTruthy();

    rows = [row()];
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    expect(screen.getByText("Pro (test)")).toBeTruthy();
    const callsAfter = from.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS * 3);
    });
    expect(from.mock.calls.length).toBe(callsAfter);
  });

  it("stops after the limit with a refresh hint", async () => {
    vi.useFakeTimers();
    from.mockImplementation(billingSubscriptionsQuery([]));
    await renderCard("/settings?billing=success");
    await act(async () => {
      vi.advanceTimersByTime(POLL_LIMIT_MS);
    });
    expect(
      screen.getByText("Stripe confirmed checkout; your plan will appear shortly. Refresh in a minute."),
    ).toBeTruthy();
    const calls = from.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS * 3);
    });
    expect(from.mock.calls.length).toBe(calls);
  });
});
