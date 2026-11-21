import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdAccountsPage from "./AdAccountsPage";
import { noSession, profilesQuery, subscription, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { toast, getSession, onAuthStateChange, from, invoke } = vi.hoisted(() => ({
  toast: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast }),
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

const renderPage = async () => {
  render(
    <MemoryRouter initialEntries={["/ad-accounts"]}>
      <AdAccountsPage />
    </MemoryRouter>,
  );
  await act(async () => {});
};

describe("AdAccountsPage Analyze", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    from.mockImplementation(profilesQuery({ id: "u", full_name: "Pat Lee", avatar_url: null, email: "pat@example.com" }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a guest the prompt that leads to the Overview, with no Supabase reads or edge call", async () => {
    getSession.mockResolvedValue(noSession);
    await renderPage();

    fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);

    expect(await screen.findByRole("dialog", { name: "Sign in to run AI analysis" })).toBeTruthy();
    expect(
      screen.getByText(
        "It uses a real AI model and is limited per account. You'll land on the Overview, where you can run it.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/return to this page/)).toBeNull();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login?next=%2Fdashboard");
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/signup?next=%2Fdashboard");
    expect(screen.queryByText("Analyzing...")).toBeNull();
    expect(from).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("keeps the signed-in behaviour: the placeholder toast, no prompt", async () => {
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    await renderPage();
    vi.useFakeTimers();

    fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);
    expect(screen.getByText("Analyzing...")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(toast).toHaveBeenCalledWith({
      title: "Analysis unavailable",
      description: "Run AI analysis from the Overview page for now.",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });
});
