import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AdAccountsTable from "./AdAccountsTable";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { toast, getSession, getUser, invoke } = vi.hoisted(() => ({
  toast: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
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
    },
    functions: {
      invoke: (...args: unknown[]) => invoke(...args),
    },
  },
}));

const signedIn = () => {
  getSession.mockResolvedValue({
    data: { session: { access_token: "user-access-token" } },
    error: null,
  });
  getUser.mockResolvedValue({
    data: { user: { id: "11111111-1111-4111-8111-111111111111", is_anonymous: false } },
    error: null,
  });
};

describe("AdAccountsTable analyze", () => {
  beforeEach(() => {
    toast.mockReset();
    getSession.mockReset();
    getUser.mockReset();
    invoke.mockReset();
  });

  it("sends the signed-in access token and renders recommendations as text", async () => {
    signedIn();
    invoke.mockResolvedValue({
      data: {
        success: true,
        recommendations: "1. Refresh creative\n<script>alert(1)</script>",
      },
      error: null,
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    render(<AdAccountsTable onAnalyze={vi.fn()} searchQuery="" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);

    await waitFor(() => {
      expect(screen.getByText("<script>alert(1)</script>")).toBeTruthy();
    });
    expect(document.querySelector("script")).toBeNull();
    expect(invoke).toHaveBeenCalledWith("analyze-ad-account", {
      headers: { Authorization: "Bearer user-access-token" },
      body: {
        accountName: "Nike Campaign",
        platform: "Facebook",
        spend: 4200,
        impressions: 80000,
        clicks: 1200,
        conversions: 45,
      },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    expect(screen.getAllByRole("button", { name: "Analyze" })).toHaveLength(5);
  });

  it("explains a missing session and does not invoke Analyze", async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "Auth session missing" } });

    render(<AdAccountsTable onAnalyze={vi.fn()} searchQuery="" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);

    await waitFor(() => {
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({
        title: "Sign in required",
        description: "Sign in to analyze an account.",
      }));
    });
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button", { name: "Analyze" })[0].hasAttribute("disabled")).toBe(false);
  });

  it("explains an expired session", async () => {
    getSession
      .mockResolvedValueOnce({ data: { session: { access_token: "expired-token" } }, error: null })
      .mockResolvedValueOnce({ data: { session: null }, error: null });
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "jwt expired" } });

    render(<AdAccountsTable onAnalyze={vi.fn()} searchQuery="" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);

    await waitFor(() => {
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({
        title: "Session expired",
        description: "Sign in again to analyze an account.",
      }));
    });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("explains a cooldown response and resets the loading state", async () => {
    signedIn();
    invoke.mockResolvedValue({
      data: null,
      error: {
        context: new Response(JSON.stringify({
          success: false,
          error: "rate_limited",
          reason: "cooldown",
          retry_after_seconds: 42,
        }), { status: 429, headers: { "content-type": "application/json" } }),
      },
    });

    render(<AdAccountsTable onAnalyze={vi.fn()} searchQuery="" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);

    await waitFor(() => {
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({
        title: "Analysis limit reached",
        description: "Please wait 42 seconds before analyzing again.",
      }));
    });
    expect(screen.getAllByRole("button", { name: "Analyze" })[0].hasAttribute("disabled")).toBe(false);
  });

  it("allows only one Analyze request at a time", async () => {
    let release: (value: unknown) => void = () => {};
    signedIn();
    invoke.mockImplementation(() => new Promise((resolve) => {
      release = resolve;
    }));

    render(<AdAccountsTable onAnalyze={vi.fn()} searchQuery="" />);
    const buttons = screen.getAllByRole("button", { name: "Analyze" });
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(screen.getAllByRole("button", { name: "Analyzing..." })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Analyze" }).every((button) => button.hasAttribute("disabled"))).toBe(true);

    release({
      data: { success: true, recommendations: "1. Keep the winning ad." },
      error: null,
    });
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Analyze" }).every((button) => !button.hasAttribute("disabled"))).toBe(true);
    });
  });
});
