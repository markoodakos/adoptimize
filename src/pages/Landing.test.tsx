import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import Landing from "./Landing";
import { noSession, subscription, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { getSession, onAuthStateChange, signOut } = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
      signOut: (...args: unknown[]) => signOut(...args),
    },
  },
}));

const Probe = () => {
  const location = useLocation();
  return <p data-testid="probe">{`${location.pathname}|${JSON.stringify(location.state ?? null)}`}</p>;
};

const renderLanding = async (state?: unknown) => {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/", state }]}>
      <Probe />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/dashboard" element={<p>Dashboard page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await act(async () => {});
};

const probe = () => screen.getByTestId("probe").textContent;
const landingShown = () => screen.getAllByRole("heading", { level: 1 }).length > 0;

describe("Landing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    getSession.mockResolvedValue(noSession);
    signOut.mockResolvedValue({ error: null });
  });

  it("sends a signed-in visitor to the dashboard", async () => {
    getSession.mockResolvedValue(userSession());
    await renderLanding();
    expect(await screen.findByText("Dashboard page")).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("shows the landing page to a signed-out visitor", async () => {
    await renderLanding();
    await waitFor(() => expect(landingShown()).toBe(true));
    expect(probe()).toBe("/|null");
    expect(signOut).not.toHaveBeenCalled();
  });

  it("after account deletion, signs out locally before reading the session and stays on /", async () => {
    // The stored session would still be there if anything read it before the sign-out.
    getSession.mockResolvedValue(userSession());
    let finishSignOut!: (value: unknown) => void;
    signOut.mockReturnValue(new Promise((resolve) => { finishSignOut = resolve; }));
    await renderLanding({ accountDeleted: true });

    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    // Nothing on / reads the session while the sign-out runs.
    expect(getSession).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();

    getSession.mockResolvedValue(noSession);
    await act(async () => finishSignOut({ error: null }));

    await waitFor(() => expect(landingShown()).toBe(true));
    expect(probe()).toBe("/|null");
    expect(screen.queryByText("Dashboard page")).toBeNull();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("after account deletion, stays on / and clears the state even if sign-out throws", async () => {
    // Worst case: the sign-out fails and a session is still readable. No redirect this visit.
    getSession.mockResolvedValue(userSession());
    signOut.mockRejectedValue(new Error("storage unavailable"));
    await renderLanding({ accountDeleted: true });

    await waitFor(() => expect(landingShown()).toBe(true));
    expect(probe()).toBe("/|null");
    expect(screen.queryByText("Dashboard page")).toBeNull();
  });

  it("ignores other location state", async () => {
    getSession.mockResolvedValue(userSession());
    await renderLanding({ accountDeleted: "yes" });
    expect(await screen.findByText("Dashboard page")).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
  });
});
