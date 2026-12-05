import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ForgotPasswordPage from "./ForgotPasswordPage";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const { resetPasswordForEmail } = vi.hoisted(() => ({ resetPasswordForEmail: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      resetPasswordForEmail: (...args: unknown[]) => resetPasswordForEmail(...args),
    },
  },
}));

const submitForm = () => {
  render(
    <MemoryRouter>
      <ForgotPasswordPage />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByPlaceholderText("you@agency.com"), { target: { value: "pat@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
};

describe("ForgotPasswordPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the sent view, with the sender address, when the request is accepted", async () => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    submitForm();

    expect(await screen.findByText("Check your email")).toBeTruthy();
    expect(document.body.textContent).toContain("It comes from noreply@odako.dev.");
  });

  it("stays on the form and shows the error when the request fails", async () => {
    resetPasswordForEmail.mockResolvedValue({ data: null, error: { message: "Error sending recovery email", status: 500 } });
    submitForm();

    expect(await screen.findByText("Error sending recovery email")).toBeTruthy();
    expect(screen.queryByText("Check your email")).toBeNull();
    expect(screen.getByRole("button", { name: "Send reset link" })).toBeTruthy();
  });

  it("says to try again later when the request is rate limited", async () => {
    resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: { message: "email rate limit exceeded", status: 429, code: "over_email_send_rate_limit" },
    });
    submitForm();

    expect(await screen.findByText("We can't send another email right now. Please try again later.")).toBeTruthy();
    expect(screen.queryByText("email rate limit exceeded")).toBeNull();
    expect(screen.queryByText("Check your email")).toBeNull();
  });
});
