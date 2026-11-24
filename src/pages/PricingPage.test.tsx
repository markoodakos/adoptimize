import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PricingPage from "./PricingPage";
import { noSession, subscription, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { getSession, onAuthStateChange } = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
    },
  },
}));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/pricing"]}>
      <PricingPage />
    </MemoryRouter>,
  );

describe("PricingPage back link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The page scrolls to the top on mount; jsdom doesn't implement scrollTo.
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    onAuthStateChange.mockReturnValue(subscription());
  });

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
