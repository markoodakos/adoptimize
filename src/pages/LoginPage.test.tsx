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
