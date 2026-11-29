import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import SettingsPage from "./SettingsPage";
import Landing from "./Landing";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { billingSubscriptionsQuery, profilesQuery, subscription, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { getSession, onAuthStateChange, signOut, from, invoke, toast } = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  from: vi.fn(),
  invoke: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
      signOut: (...args: unknown[]) => signOut(...args),
    },
    from: (...args: unknown[]) => from(...args),
    functions: {
      invoke: (...args: unknown[]) => invoke(...args),
    },
  },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast }),
  toast,
}));

// profiles for useAuth, billing_subscriptions (no plan) for the Billing card.
const fromTables = (table: string) =>
  table === "billing_subscriptions"
    ? billingSubscriptionsQuery([])()
    : profilesQuery({ id: "u", full_name: "Pat Lee", avatar_url: null, email: "pat@example.com" })();

const Probe = () => <p data-testid="probe">{useLocation().pathname}</p>;

// The real Landing sits at "/": after a deletion it signs out and must not redirect.
const renderPage = async ({ protectedSettings = false } = {}) => {
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <Probe />
      <Routes>
        <Route
          path="/settings"
          element={protectedSettings ? <ProtectedRoute><SettingsPage /></ProtectedRoute> : <SettingsPage />}
        />
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/dashboard" element={<p>Dashboard page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await act(async () => {});
};

const path = () => screen.getByTestId("probe").textContent;

// On "/" with the landing content rendered (Landing renders nothing while it checks).
const expectOnLanding = async () => {
  await waitFor(() => {
    expect(path()).toBe("/");
    expect(screen.queryByRole("heading", { name: "Settings" })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBeGreaterThan(0);
  });
};

// A FunctionsHttpError carries the response as `context`.
const httpError = (status: number) => ({
  name: "FunctionsHttpError",
  context: new Response(JSON.stringify({ success: false }), { status }),
});

const openDialog = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
  return screen.findByRole("alertdialog");
};

const confirmInput = () => screen.getByLabelText("Type DELETE to confirm");
const confirmButton = () => screen.getByRole("button", { name: "Delete account" });

const typeAndConfirm = async () => {
  await openDialog();
  fireEvent.change(confirmInput(), { target: { value: "DELETE" } });
  fireEvent.click(confirmButton());
};

describe("Settings danger zone", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    from.mockImplementation(fromTables);
    signOut.mockResolvedValue({ error: null });
  });

  it("no longer offers deletion by email", async () => {
    await renderPage();
    expect(screen.queryByRole("link", { name: "Request deletion" })).toBeNull();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  it("links the Privacy Policy", async () => {
    await renderPage();
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
  });

  it("keeps the delete button disabled until DELETE is typed exactly", async () => {
    await renderPage();
    await openDialog();
    expect(confirmButton()).toHaveProperty("disabled", true);

    for (const value of ["delete", "DELET", "DELETE ", " DELETE", "Delete"]) {
      fireEvent.change(confirmInput(), { target: { value } });
      expect(confirmButton()).toHaveProperty("disabled", true);
    }

    fireEvent.change(confirmInput(), { target: { value: "DELETE" } });
    expect(confirmButton()).toHaveProperty("disabled", false);
  });

  it("clears the typed word when the dialog is cancelled", async () => {
    await renderPage();
    await openDialog();
    fireEvent.change(confirmInput(), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

    await openDialog();
    expect((confirmInput() as HTMLInputElement).value).toBe("");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("deletes with the access token only, signs out locally and goes home", async () => {
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    await renderPage();
    await typeAndConfirm();

    await expectOnLanding();
    expect(invoke).toHaveBeenCalledTimes(1);
    const [name, options] = invoke.mock.calls[0];
    expect(name).toBe("delete-account");
    expect(options).toEqual({ method: "POST", headers: { Authorization: "Bearer user-access-token" } });
    expect(JSON.stringify(options)).not.toMatch(/11111111|pat@example/);
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "local" }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Account deleted" })),
    );
  });

  // Regression, two races:
  // 1. react-router applies navigate("/") as a transition, so a SIGNED_OUT fired while
  //    /settings was still rendered let ProtectedRoute redirect to /login.
  // 2. supabase-js has no lock, so a getSession() started alongside the sign-out can still
  //    read the old session; Landing would then redirect to /dashboard.
  it("lands on / (not /login or /dashboard) when sign-out fires SIGNED_OUT", async () => {
    const listeners: Array<(event: string, session: unknown) => void> = [];
    onAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
      listeners.push(cb);
      return {
        data: { subscription: { unsubscribe: () => void listeners.splice(listeners.indexOf(cb), 1) } },
      };
    });
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    // Like supabase-js local sign-out: the session is removed a few ticks in (a getSession
    // started at the same time still sees it), SIGNED_OUT fires, then the revoke request runs.
    signOut.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 0));
      getSession.mockResolvedValue({ data: { session: null }, error: null });
      for (const cb of [...listeners]) cb("SIGNED_OUT", null);
      await new Promise((r) => setTimeout(r, 20));
      return { error: null };
    });

    await renderPage({ protectedSettings: true });
    await typeAndConfirm();

    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "local" }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    await expectOnLanding();
    expect(screen.queryByText("Login page")).toBeNull();
    expect(screen.queryByText("Dashboard page")).toBeNull();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("shows a loading state and ignores a second submit while deleting", async () => {
    let resolve!: (value: unknown) => void;
    invoke.mockReturnValue(new Promise((r) => { resolve = r; }));
    await renderPage();
    await typeAndConfirm();

    const busy = await screen.findByRole("button", { name: "Deleting…" });
    expect(busy).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveProperty("disabled", true);
    expect(confirmInput()).toHaveProperty("disabled", true);

    fireEvent.submit(busy.closest("form")!);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeTruthy();

    await act(async () => resolve({ data: { success: true }, error: null }));
    await expectOnLanding();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("shows an error toast and stays signed in when deletion fails", async () => {
    invoke.mockResolvedValue({ data: null, error: httpError(503) });
    await renderPage();
    await typeAndConfirm();

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Couldn't delete your account", variant: "destructive" }),
      ),
    );
    expect(signOut).not.toHaveBeenCalled();
    expect(path()).toBe("/settings");
    // The dialog stays open with the typed word, so a retry is one click.
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(confirmButton()).toHaveProperty("disabled", false);
  });

  it("treats an unexpected response or a thrown error as a failure", async () => {
    invoke.mockResolvedValueOnce({ data: { success: false }, error: null });
    invoke.mockRejectedValueOnce(new Error("network"));
    await renderPage();
    await typeAndConfirm();
    await waitFor(() => expect(confirmButton()).toHaveProperty("disabled", false));
    fireEvent.click(confirmButton());
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
    for (const [call] of toast.mock.calls) {
      expect(call).toEqual(expect.objectContaining({ title: "Couldn't delete your account" }));
    }
    expect(signOut).not.toHaveBeenCalled();
  });

  it("asks to sign in again on 401", async () => {
    invoke.mockResolvedValue({ data: null, error: httpError(401) });
    await renderPage();
    await typeAndConfirm();

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Session expired" })),
    );
    expect(signOut).not.toHaveBeenCalled();
  });

  it("does not call the function without an access token", async () => {
    await renderPage();
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    await typeAndConfirm();

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Session expired" })),
    );
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("Settings billing section", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    from.mockImplementation(fromTables);
  });

  it("shows the Billing card between Appearance and Account", async () => {
    await renderPage();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Profile", "Appearance", "Billing", "Account", "Danger Zone"]);
    expect(screen.getByText("Starter (free)")).toBeTruthy();
  });
});

describe("Settings account section", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    from.mockImplementation(fromTables);
  });

  it("shows Sign out in the sidebar and in the Account section", async () => {
    await renderPage();
    expect(await screen.findByText("Pat Lee")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Account" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Sign out" })).toHaveLength(2);
  });

  it("signs out from the Account section", async () => {
    signOut.mockResolvedValue({ error: null });
    await renderPage();

    const buttons = await screen.findAllByRole("button", { name: "Sign out" });
    const settingsButton = buttons.find((b) => b.textContent === "Sign out");
    fireEvent.click(settingsButton!);

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });
});
