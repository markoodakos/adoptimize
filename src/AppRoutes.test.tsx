import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import AppRoutes from "./AppRoutes";
import { saveOAuthReturn } from "@/lib/returnTo";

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

// Route guarding is under test here, not the pages themselves. LoginPage is real,
// since its forward to ?next= is part of the email-confirmation return.
vi.mock("./pages/DashboardLayout", () => ({ default: () => <p>Dashboard page</p> }));
vi.mock("./pages/AdAccountsPage", () => ({ default: () => <p>Ad accounts page</p> }));
vi.mock("./pages/CampaignsPage", () => ({ default: () => <p>Campaigns page</p> }));
vi.mock("./pages/AnalyticsPage", () => ({ default: () => <p>Analytics page</p> }));
vi.mock("./pages/SettingsPage", () => ({ default: () => <p>Settings page</p> }));

const Location = () => {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
};

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <Location />
    </MemoryRouter>,
  );

const signedOut = () => getSession.mockResolvedValue({ data: { session: null }, error: null });
const signedIn = () =>
  getSession.mockResolvedValue({
    data: { session: { access_token: "token", user: { id: "11111111-1111-4111-8111-111111111111" } } },
    error: null,
  });

describe("AppRoutes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  });

  it.each([
    ["/dashboard", "Dashboard page"],
    ["/ad-accounts", "Ad accounts page"],
    ["/campaigns", "Campaigns page"],
    ["/analytics", "Analytics page"],
  ])("lets a guest open %s", async (path, text) => {
    signedOut();
    renderAt(path);
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe(path);
  });

  it.each([
    ["signed out", signedOut],
    ["signed in", signedIn],
  ])("shows the privacy page at /privacy when %s", async (_label, setSession) => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    setSession();
    renderAt("/privacy");
    expect(await screen.findByRole("heading", { level: 1, name: "Privacy Policy" })).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe("/privacy");
  });

  it("sends a guest from /settings to sign in with a return path", async () => {
    signedOut();
    renderAt("/settings");
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe("/login?next=%2Fsettings");
    expect(screen.queryByText("Settings page")).toBeNull();
  });

  it.each([
    ["/dashboard", "Dashboard page"],
    ["/ad-accounts", "Ad accounts page"],
    ["/campaigns", "Campaigns page"],
    ["/analytics", "Analytics page"],
    ["/settings", "Settings page"],
  ])("lets a signed-in user open %s", async (path, text) => {
    signedIn();
    renderAt(path);
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it.each([
    ["/settings", "Settings page"],
    ["/pricing", "Simple, transparent pricing"],
    ["/ad-accounts", "Ad accounts page"],
  ])("forwards a confirmed sign-up from /login?next=%s to that page", async (next, text) => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    signedIn();
    renderAt(`/login?next=${encodeURIComponent(next)}`);
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe(next);
  });

  it("returns a user to the saved page after Google sign-in lands on /dashboard", async () => {
    saveOAuthReturn("/ad-accounts");
    signedIn();
    renderAt("/dashboard");
    expect(await screen.findByText("Ad accounts page")).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe("/ad-accounts");
    expect(screen.queryByText("Dashboard page")).toBeNull();
    expect(sessionStorage.getItem("adoptimize-return-to")).toBeNull();
  });

  it("keeps a guest on the page when a return path is saved but sign-in did not finish", async () => {
    saveOAuthReturn("/ad-accounts");
    signedOut();
    renderAt("/dashboard");
    expect(await screen.findByText("Dashboard page")).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe("/dashboard");
  });
});
