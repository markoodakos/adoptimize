import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import SettingsPage from "./SettingsPage";
import { profilesQuery, subscription, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { getSession, onAuthStateChange, signOut, from } = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
      signOut: (...args: unknown[]) => signOut(...args),
    },
    from: (...args: unknown[]) => from(...args),
  },
}));

const renderPage = async () => {
  render(
    <MemoryRouter initialEntries={["/settings"]}>
      <SettingsPage />
    </MemoryRouter>,
  );
  await act(async () => {});
};

describe("Settings danger zone", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    from.mockImplementation(profilesQuery({ id: "u", full_name: "Pat Lee", avatar_url: null, email: "pat@example.com" }));
  });

  it("requests deletion by email without user data in the link", async () => {
    await renderPage();

    const link = screen.getByRole("link", { name: "Request deletion" });
    expect(link.getAttribute("href")).toBe(
      "mailto:marko@odako.dev?subject=Delete%20my%20AdOptimize%20account",
    );
    expect(link.getAttribute("href")).not.toMatch(/pat|example/i);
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
