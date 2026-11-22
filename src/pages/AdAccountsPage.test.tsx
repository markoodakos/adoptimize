import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import AdAccountsPage from "./AdAccountsPage";
import { noSession, profilesQuery, subscription, USER_ID, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { toast, getSession, getUser, onAuthStateChange, from, invoke } = vi.hoisted(() => ({
  toast: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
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
      getUser: (...args: unknown[]) => getUser(...args),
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

const runAnalysis = async () => {
  fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);
  await screen.findByRole("dialog", { name: "Analyze Norvalis Campaign" });
  fireEvent.click(screen.getByRole("button", { name: "Run analysis" }));
};

describe("AdAccountsPage Analyze", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    onAuthStateChange.mockReturnValue(subscription());
    from.mockImplementation(profilesQuery({ id: "u", full_name: "Pat Lee", avatar_url: null, email: "pat@example.com" }));
  });

  it("renders the shared table once, with the demo values", async () => {
    getSession.mockResolvedValue(noSession);
    await renderPage();

    expect(screen.getByRole("heading", { name: "Ad Accounts" })).toBeTruthy();
    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Analyze" })).toHaveLength(5);
    expect(screen.getByText("$4,200")).toBeTruthy();
    expect(screen.getByText("4.2%")).toBeTruthy();
  });

  it("shows a guest the prompt that returns to /ad-accounts, with no Supabase reads or edge call", async () => {
    getSession.mockResolvedValue(noSession);
    await renderPage();
    await runAnalysis();

    expect(await screen.findByRole("dialog", { name: "Sign in to run AI analysis" })).toBeTruthy();
    expect(screen.getByText("It uses a real AI model and is limited per account. You'll return to this page.")).toBeTruthy();
    expect(screen.queryByText(/land on the Overview/)).toBeNull();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login?next=%2Fad-accounts");
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/signup?next=%2Fad-accounts");
    expect(from).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("runs the real analysis for a signed-in user", async () => {
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    getUser.mockResolvedValue({ data: { user: { id: USER_ID, is_anonymous: false } }, error: null });
    invoke.mockResolvedValue({ data: { success: true, recommendations: "1. Shift budget to the best ad set." }, error: null });
    await renderPage();
    await runAnalysis();

    await waitFor(() => expect(screen.getByText("1. Shift budget to the best ad set.")).toBeTruthy());
    expect(invoke).toHaveBeenCalledWith("analyze-ad-account", expect.objectContaining({
      body: expect.objectContaining({ accountName: "Norvalis Campaign", spend: 4200, clicks: 4_200 }),
    }));
    expect(toast).not.toHaveBeenCalled();
  });
});
