import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import LoginPage from "./LoginPage";
import { noSession, userSession } from "@/test/supabaseMock";
import { peekOAuthReturn, saveOAuthReturn } from "@/lib/returnTo";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { getSession, signInWithPassword, signInWithOAuth } = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      signInWithPassword: (...args: unknown[]) => signInWithPassword(...args),
      signInWithOAuth: (...args: unknown[]) => signInWithOAuth(...args),
    },
  },
}));

const Location = () => {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
};

const renderLogin = async (path: string) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<p>Elsewhere</p>} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
  await act(async () => {});
};

describe("LoginPage return path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    signInWithOAuth.mockResolvedValue({ data: {}, error: null });
  });

  it("saves the page for Google sign-in and keeps redirectTo on /dashboard", async () => {
    getSession.mockResolvedValue(noSession);
    await renderLogin("/login?next=%2Fcampaigns");

    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }));

    await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledTimes(1));
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
        queryParams: { prompt: "select_account" },
      },
    });
    expect(peekOAuthReturn()).toBe("/campaigns");
  });

  it("ignores an off-site next", async () => {
    getSession.mockResolvedValue(noSession);
    await renderLogin("/login?next=https%3A%2F%2Fevil.example");

    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }));

    await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledTimes(1));
    expect(peekOAuthReturn()).toBe("/dashboard");
    expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup?next=%2Fdashboard");
  });

  it("sends an email sign-in to next and clears any saved Google return", async () => {
    getSession.mockResolvedValue(noSession);
    signInWithPassword.mockResolvedValue({ data: {}, error: null });
    saveOAuthReturn("/analytics");
    await renderLogin("/login?next=%2Fsettings");

    expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup?next=%2Fsettings");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/settings"));
    expect(peekOAuthReturn()).toBeNull();
  });

  it("opens the privacy policy in a new tab so the form is kept", async () => {
    getSession.mockResolvedValue(noSession);
    await renderLogin("/login");

    const link = screen.getByRole("link", { name: "Privacy Policy" });
    expect(link.getAttribute("href")).toBe("/privacy");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("sends an already signed-in user to next", async () => {
    getSession.mockResolvedValue(userSession());
    await renderLogin("/login?next=%2Fanalytics");
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/analytics"));
  });
});

describe("LoginPage confirmation link error", () => {
  const NOTICE = /This confirmation link has expired or was already used/;

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/");
  });
  afterEach(() => window.history.replaceState(null, "", "/"));

  it.each([
    "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
    "#error_code=otp_expired",
  ])("explains an expired or used link (%s) and keeps the form", async (hash) => {
    window.history.replaceState({ idx: 0 }, "", `/login?next=%2Fpricing${hash}`);
    getSession.mockResolvedValue(noSession);
    await renderLogin("/login?next=%2Fpricing");

    expect(screen.getByRole("alert").textContent).toMatch(NOTICE);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup?next=%2Fpricing");
  });

  it("clears the error from the address so a refresh doesn't show it again", async () => {
    window.history.replaceState({ idx: 0 }, "", "/login?next=%2Fpricing#error=access_denied&error_code=otp_expired");
    getSession.mockResolvedValue(noSession);
    await renderLogin("/login?next=%2Fpricing");

    expect(window.location.hash).toBe("");
    expect(window.location.pathname + window.location.search).toBe("/login?next=%2Fpricing");
    expect(window.history.state).toEqual({ idx: 0 });
  });

  it("shows no notice without an error in the address", async () => {
    window.history.replaceState(null, "", "/login?next=%2Fpricing#something=else");
    getSession.mockResolvedValue(noSession);
    await renderLogin("/login?next=%2Fpricing");

    expect(screen.queryByRole("alert")).toBeNull();
    expect(window.location.hash).toBe("#something=else");
  });

  it("still sends a signed-in user to next", async () => {
    window.history.replaceState(null, "", "/login?next=%2Fsettings#error_code=otp_expired");
    getSession.mockResolvedValue(userSession());
    await renderLogin("/login?next=%2Fsettings");

    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/settings"));
  });
});
