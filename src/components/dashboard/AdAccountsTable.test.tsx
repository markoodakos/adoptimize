import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import AdAccountsTable from "./AdAccountsTable";
import { DEMO_METRICS_KEY } from "@/lib/demoMetrics";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { toast, getSession, getUser, invoke, onAuthStateChange } = vi.hoisted(() => ({
  toast: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
  invoke: vi.fn(),
  onAuthStateChange: vi.fn(),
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
    functions: {
      invoke: (...args: unknown[]) => invoke(...args),
    },
  },
}));

const signedInSession = {
  data: { session: { access_token: "user-access-token", user: { id: "11111111-1111-4111-8111-111111111111" } } },
  error: null,
};

// Renders and lets the session check settle (Run waits until it has).
const renderTable = async (path = "/dashboard") => {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AdAccountsTable searchQuery="" />
    </MemoryRouter>,
  );
  await act(async () => {});
  return view;
};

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

const guest = () => getSession.mockResolvedValue({ data: { session: null }, error: null });

// Opens the Analyze dialog for a table row.
const openDialog = (row = 0, name = "Norvalis Campaign") => {
  fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[row]);
  return screen.findByRole("dialog", { name: `Analyze ${name}` });
};

const runAnalysis = async (row = 0, name = "Norvalis Campaign") => {
  await openDialog(row, name);
  fireEvent.click(screen.getByRole("button", { name: "Run analysis" }));
};

const closeDialog = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
};

const setField = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

const fieldValue = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

const savedEdits = () => JSON.parse(sessionStorage.getItem(DEMO_METRICS_KEY) ?? "null");

const norvalisDemo = {
  accountName: "Norvalis Campaign",
  platform: "Facebook",
  spend: 4200,
  impressions: 100_000,
  clicks: 4_200,
  conversions: 168,
};

const succeed = () => invoke.mockResolvedValue({
  data: { success: true, recommendations: "1. Keep the winning ad." },
  error: null,
});

const resetMocks = () => {
  toast.mockReset();
  getSession.mockReset();
  getUser.mockReset();
  invoke.mockReset();
  onAuthStateChange.mockReset();
  onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  sessionStorage.clear();
};

describe("AdAccountsTable analyze", () => {
  beforeEach(resetMocks);

  it("shows a guest the sign-in prompt and never calls Supabase Auth or the edge function", async () => {
    guest();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await renderTable();
    await openDialog();
    setField("Spend ($)", "5000");
    fireEvent.click(screen.getByRole("button", { name: "Run analysis" }));

    expect(await screen.findByRole("dialog", { name: "Sign in to run AI analysis" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Analyze Norvalis Campaign" })).toBeNull();
    expect(screen.getByText("It uses a real AI model and is limited per account. You'll return to this page.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login?next=%2Fdashboard");
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/signup?next=%2Fdashboard");
    // Edits are saved before the prompt opens, so they survive the sign-in round trip.
    expect(savedEdits()).toEqual({ 1: { spend: 5000, impressions: 100_000, clicks: 4_200, conversions: 168 } });
    expect(getSession).toHaveBeenCalledTimes(1); // the session hook only
    expect(getUser).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    fetchSpy.mockRestore();

    fireEvent.click(screen.getByRole("button", { name: "Keep exploring" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("sends a guest's sign-in from /ad-accounts back to /ad-accounts", async () => {
    guest();
    await renderTable("/ad-accounts");
    await runAnalysis();

    await screen.findByRole("dialog", { name: "Sign in to run AI analysis" });
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login?next=%2Fad-accounts");
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/signup?next=%2Fad-accounts");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("sends the signed-in access token and the account's mock metrics, and renders recommendations as text", async () => {
    signedIn();
    invoke.mockResolvedValue({
      data: {
        success: true,
        recommendations: "1. Refresh creative\n<script>alert(1)</script>",
      },
      error: null,
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await renderTable();
    await runAnalysis();

    await waitFor(() => {
      expect(screen.getByText("<script>alert(1)</script>")).toBeTruthy();
    });
    expect(document.querySelector("script")).toBeNull();
    expect(screen.getByText("AI Recommendations — Norvalis Campaign")).toBeTruthy();
    expect(invoke).toHaveBeenCalledWith("analyze-ad-account", {
      headers: { Authorization: "Bearer user-access-token" },
      body: norvalisDemo,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    expect(screen.getAllByRole("button", { name: "Analyze" })).toHaveLength(5);
  });

  it("explains a session that is gone at click time and does not invoke Analyze", async () => {
    getSession
      .mockResolvedValueOnce(signedInSession)
      .mockResolvedValue({ data: { session: null }, error: null });
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "Auth session missing" } });

    await renderTable();
    await runAnalysis();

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
      .mockResolvedValueOnce(signedInSession)
      .mockResolvedValueOnce({ data: { session: { access_token: "expired-token" } }, error: null })
      .mockResolvedValueOnce({ data: { session: null }, error: null });
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "jwt expired" } });

    await renderTable();
    await runAnalysis();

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

    await renderTable();
    await runAnalysis();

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

    await renderTable();
    await runAnalysis();

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(screen.getAllByRole("button", { name: "Analyzing..." })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Analyze" }).every((button) => button.hasAttribute("disabled"))).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Analyze" })[0]);
    expect(screen.queryByRole("dialog")).toBeNull();

    release({
      data: { success: true, recommendations: "1. Keep the winning ad." },
      error: null,
    });
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Analyze" }).every((button) => !button.hasAttribute("disabled"))).toBe(true);
    });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});

describe("AdAccountsTable editable demo metrics", () => {
  beforeEach(resetMocks);

  it("shows the account read-only with demo wording and live rates", async () => {
    signedIn();
    await renderTable();
    await openDialog(1, "Brevik Stories");

    expect(screen.getByText(/^Instagram · Demo numbers\. Edit them to see how the AI responds\. Nothing is saved; edits stay in this browser tab\.$/)).toBeTruthy();
    expect(screen.getByText("It uses a real AI model and is limited per account.")).toBeTruthy();
    expect(fieldValue("Spend ($)")).toBe("3100");
    expect(fieldValue("Impressions")).toBe("120000");
    expect(screen.getByText("3.10%")).toBeTruthy(); // CTR matches the table

    setField("Spend ($)", "1234.5");
    setField("Impressions", "50000");
    setField("Clicks", "1000");
    setField("Conversions", "25");
    expect(screen.getByText("2.00%")).toBeTruthy(); // CTR
    expect(screen.getByText("$1.23")).toBeTruthy(); // CPC
    expect(screen.getByText("2.50%")).toBeTruthy(); // conversion rate
  });

  it("sends edited numbers, marks the row as edited and keeps the demo values in the table", async () => {
    signedIn();
    succeed();
    await renderTable();
    await openDialog(1, "Brevik Stories");
    setField("Spend ($)", "1234.5");
    setField("Impressions", "50000");
    setField("Clicks", "1000");
    setField("Conversions", "25");
    fireEvent.click(screen.getByRole("button", { name: "Run analysis" }));

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke).toHaveBeenCalledWith("analyze-ad-account", {
      headers: { Authorization: "Bearer user-access-token" },
      body: {
        accountName: "Brevik Stories",
        platform: "Instagram",
        spend: 1234.5,
        impressions: 50_000,
        clicks: 1_000,
        conversions: 25,
      },
    });
    expect(screen.getAllByText("Edited")).toHaveLength(1);
    expect(screen.getByText("$3,100")).toBeTruthy();
    expect(screen.queryByText("$1,234.5")).toBeNull();
  });

  it("restores saved edits after a remount and leaves untouched accounts on mock data", async () => {
    signedIn();
    succeed();
    const first = await renderTable();
    await openDialog();
    setField("Clicks", "3000");
    await closeDialog();
    first.unmount();

    await renderTable("/ad-accounts");
    expect(screen.getAllByText("Edited")).toHaveLength(1);
    await openDialog();
    expect(fieldValue("Clicks")).toBe("3000");
    await closeDialog();

    await runAnalysis(4, "Pellmoor");
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke.mock.calls[0][1].body).toEqual({
      accountName: "Pellmoor",
      platform: "Instagram",
      spend: 900,
      impressions: 80_000,
      clicks: 720,
      conversions: 9,
    });
  });

  it("resets to demo values and clears the saved edit", async () => {
    signedIn();
    succeed();
    await renderTable();
    await openDialog();
    const reset = screen.getByRole("button", { name: "Reset to demo values" });
    expect(reset.hasAttribute("disabled")).toBe(true);

    setField("Spend ($)", "99");
    setField("Conversions", "1");
    expect(screen.getAllByText("Edited")).toHaveLength(1);
    expect(savedEdits()).toEqual({ 1: { spend: 99, impressions: 100_000, clicks: 4_200, conversions: 1 } });

    fireEvent.click(reset);
    expect(fieldValue("Spend ($)")).toBe("4200");
    expect(fieldValue("Conversions")).toBe("168");
    expect(screen.queryByText("Edited")).toBeNull();
    expect(sessionStorage.getItem(DEMO_METRICS_KEY)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Run analysis" }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(invoke.mock.calls[0][1].body).toEqual(norvalisDemo);
  });

  it("shows field errors and disables Run for invalid or inconsistent numbers", async () => {
    signedIn();
    await renderTable();
    await openDialog();
    const run = screen.getByRole("button", { name: "Run analysis" });

    setField("Clicks", "100001");
    expect(screen.getByText("Clicks can't be more than impressions.")).toBeTruthy();
    expect(screen.getByLabelText("Clicks").getAttribute("aria-invalid")).toBe("true");
    expect(run.hasAttribute("disabled")).toBe(true);

    setField("Clicks", "4200");
    setField("Spend ($)", "");
    expect(screen.getByText("Enter spend.")).toBeTruthy();
    setField("Spend ($)", "10000000.5");
    expect(screen.getByText("Spend must be between 0 and 10,000,000.")).toBeTruthy();
    setField("Spend ($)", "4200");
    setField("Conversions", "5000");
    expect(screen.getByText("Conversions can't be more than clicks.")).toBeTruthy();
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(run.hasAttribute("disabled")).toBe(true);

    fireEvent.submit(run.closest("form") as HTMLFormElement);
    expect(invoke).not.toHaveBeenCalled();
    // The last valid values were the demo values, so nothing was saved.
    expect(sessionStorage.getItem(DEMO_METRICS_KEY)).toBeNull();
  });
});
