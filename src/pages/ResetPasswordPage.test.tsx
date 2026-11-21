import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ResetPasswordPage from "./ResetPasswordPage";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { toast, getSession, updateUser, onAuthStateChange, unsubscribe } = vi.hoisted(() => ({
  toast: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      updateUser: (...args: unknown[]) => updateUser(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
    },
  },
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <ResetPasswordPage />
    </MemoryRouter>,
  );

const fillAndSubmit = (password: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
  fireEvent.click(screen.getByRole("button", { name: "Update password" }));
};

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = "";
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });
  });

  it("shows the invalid-link message when there is no session", async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    renderPage();

    expect(await screen.findByText("Link invalid or expired")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Request a new link" }).getAttribute("href")).toBe(
      "/forgot-password",
    );
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("shows the invalid-link message when the URL hash carries an error", async () => {
    window.location.hash = "#error=access_denied&error_code=otp_expired";
    renderPage();

    expect(await screen.findByText("Link invalid or expired")).toBeTruthy();
    expect(getSession).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords without calling updateUser", async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: "t" } }, error: null });
    renderPage();
    await screen.findByLabelText("New password");

    fillAndSubmit("password123", "different456");

    expect(await screen.findByText("Passwords do not match")).toBeTruthy();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("updates the password when the form is valid", async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: "t" } }, error: null });
    updateUser.mockResolvedValue({ data: {}, error: null });
    renderPage();
    await screen.findByLabelText("New password");

    fillAndSubmit("password123", "password123");

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: "password123" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Password updated" }));
  });
});
