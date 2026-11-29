import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import PricingPage from "./PricingPage";
import { Toaster } from "@/components/ui/toaster";
import { ANNUAL_UNAVAILABLE, DEMO_PLANS_NOTE, TEST_MODE_LABEL } from "@/lib/billing";
import { noSession, subscription, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { getSession, onAuthStateChange, invoke, goToStripe } = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  invoke: vi.fn(),
  goToStripe: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
    },
    functions: {
      invoke: (...args: unknown[]) => invoke(...args),
    },
  },
}));

vi.mock("@/lib/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/billing")>()),
  goToStripe: (url: string) => goToStripe(url),
}));

const CHECKOUT_URL = "https://checkout.stripe.com/c/pay/cs_test_123";

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
};

const renderPage = (entry = "/pricing") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      {/* Before the routes, as in App, so it is listening when the page's effects run. */}
      <Toaster />
      <Routes>
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );

const httpError = (status: number, body: Record<string, unknown>) => ({
  data: null,
  error: { context: new Response(JSON.stringify(body), { status }) },
});

const card = (name: string) => screen.getByRole("heading", { name, level: 3 }).parentElement as HTMLElement;
const checkoutButton = (plan: "Pro" | "Agency") => within(card(plan)).getByRole("button", { name: /get started/i });

beforeEach(() => {
  vi.clearAllMocks();
  // The page scrolls to the top on mount; jsdom doesn't implement scrollTo.
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  onAuthStateChange.mockReturnValue(subscription());
});

describe("PricingPage back link", () => {
  it("shows no back link while the session is loading", () => {
    getSession.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.queryByRole("link", { name: /back to/i })).toBeNull();
  });

  it("sends signed-out visitors back to home", async () => {
    getSession.mockResolvedValue(noSession);
    renderPage();
    await act(async () => {});
    expect(screen.getByRole("link", { name: "← Back to home" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("link", { name: /back to dashboard/i })).toBeNull();
  });

  it("sends signed-in users back to the dashboard", async () => {
    getSession.mockResolvedValue(userSession());
    renderPage();
    await act(async () => {});
    expect(screen.getByRole("link", { name: "← Back to dashboard" }).getAttribute("href")).toBe("/dashboard");
  });

  it("links the logo to home", async () => {
    getSession.mockResolvedValue(noSession);
    renderPage();
    await act(async () => {});
    expect(screen.getByRole("link", { name: "AdOptimize home" }).getAttribute("href")).toBe("/");
  });
});

describe("PricingPage copy", () => {
  it("labels test mode next to the checkout buttons and says plans change nothing", async () => {
    getSession.mockResolvedValue(noSession);
    renderPage();
    await act(async () => {});
    expect(screen.getByText(TEST_MODE_LABEL)).toBeTruthy();
    expect(TEST_MODE_LABEL).toBe(
      "Test mode, no real charges. Use card 4242 4242 4242 4242, any future date, any CVC. Don't enter real card details.",
    );
    expect(screen.getByText(DEMO_PLANS_NOTE)).toBeTruthy();
    expect(checkoutButton("Pro").getAttribute("aria-describedby")).toBe("billing-test-mode");
    expect(screen.queryByText(/billing isn't connected/i)).toBeNull();
  });

  it("states the real AI limit on every plan, with no unlimited claim", async () => {
    getSession.mockResolvedValue(noSession);
    renderPage();
    await act(async () => {});
    expect(within(card("Starter")).getByText("5 AI analyses per day")).toBeTruthy();
    expect(within(card("Pro")).getByText("5 AI analyses a day (demo limit)")).toBeTruthy();
    expect(within(card("Agency")).getByText("5 AI analyses a day (demo limit)")).toBeTruthy();
    expect(screen.queryByText(/unlimited ai analyses/i)).toBeNull();
    expect(screen.queryByText(/per month/i)).toBeNull();
  });

  it("answers 'Is billing live?' with test mode", async () => {
    getSession.mockResolvedValue(noSession);
    renderPage();
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Is billing live?" }));
    expect(screen.getByText(/^Only in Stripe test mode\./)).toBeTruthy();
  });
});

describe("PricingPage checkout", () => {
  it("sends guests to sign up with a return to /pricing, without calling billing", async () => {
    getSession.mockResolvedValue(noSession);
    renderPage();
    await act(async () => {});
    fireEvent.click(checkoutButton("Pro"));
    expect(screen.getByTestId("location").textContent).toBe("/signup?next=%2Fpricing");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("sends only the action and plan key, then redirects to Stripe Checkout", async () => {
    getSession.mockResolvedValue(userSession());
    invoke.mockResolvedValue({ data: { url: CHECKOUT_URL }, error: null });
    renderPage();
    await act(async () => {});
    await act(async () => {
      fireEvent.click(checkoutButton("Agency"));
    });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("billing", {
      method: "POST",
      headers: { Authorization: "Bearer user-access-token" },
      body: { action: "checkout", plan: "agency" },
    });
    expect(goToStripe).toHaveBeenCalledWith(CHECKOUT_URL);
  });

  it("never redirects to a URL that is not Stripe Checkout", async () => {
    getSession.mockResolvedValue(userSession());
    invoke.mockResolvedValue({ data: { url: "https://evil.example/pay" }, error: null });
    renderPage();
    await act(async () => {});
    await act(async () => {
      fireEvent.click(checkoutButton("Pro"));
    });
    expect(goToStripe).not.toHaveBeenCalled();
    expect(screen.getByText("Couldn't start checkout")).toBeTruthy();
    expect((checkoutButton("Pro") as HTMLButtonElement).disabled).toBe(false);
  });

  it("points an existing subscriber to Settings", async () => {
    getSession.mockResolvedValue(userSession());
    invoke.mockResolvedValue(httpError(409, { error: "already_subscribed" }));
    renderPage();
    await act(async () => {});
    await act(async () => {
      fireEvent.click(checkoutButton("Pro"));
    });
    expect(screen.getByText("You already have a plan")).toBeTruthy();
    expect(screen.getByText("Manage or change it in Settings → Billing.")).toBeTruthy();
    expect(goToStripe).not.toHaveBeenCalled();
  });

  it("asks to sign in again on 401", async () => {
    getSession.mockResolvedValue(userSession());
    invoke.mockResolvedValue(httpError(401, { error: "unauthorized" }));
    renderPage();
    await act(async () => {});
    await act(async () => {
      fireEvent.click(checkoutButton("Pro"));
    });
    expect(screen.getByText("Session expired")).toBeTruthy();
  });

  it("disables checkout on Annual with an explanation", async () => {
    getSession.mockResolvedValue(userSession());
    renderPage();
    await act(async () => {});
    expect(screen.queryByText(ANNUAL_UNAVAILABLE)).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Annual billing" }));
    expect(screen.getByText(ANNUAL_UNAVAILABLE)).toBeTruthy();
    expect(ANNUAL_UNAVAILABLE).toBe("Annual billing isn't available in test mode — switch to Monthly");
    for (const plan of ["Pro", "Agency"] as const) {
      expect((checkoutButton(plan) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(within(card("Pro")).getByText("$39")).toBeTruthy();
    fireEvent.click(checkoutButton("Pro"));
    expect(invoke).not.toHaveBeenCalled();
  });

  it("confirms a cancelled checkout and clears the query", async () => {
    getSession.mockResolvedValue(userSession());
    renderPage("/pricing?billing=cancelled");
    await act(async () => {});
    expect(screen.getByText("Checkout cancelled")).toBeTruthy();
    expect(screen.getByText("Nothing was charged.")).toBeTruthy();
  });
});
