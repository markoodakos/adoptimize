import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import SignupPage from "./SignupPage";
import { noSession, userSession } from "@/test/supabaseMock";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

type AuthCallback = (event: string, session: unknown) => void;

const { getSession, signUp, resend, onAuthStateChange, unsubscribe } = vi.hoisted(() => ({
  getSession: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      signUp: (...args: unknown[]) => signUp(...args),
      resend: (...args: unknown[]) => resend(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChange(...args),
    },
  },
}));

const Location = () => {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
};

const renderSignup = async (path: string) => {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="*" element={<p>Elsewhere</p>} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
  await act(async () => {});
  return view;
};

const submitForm = async () => {
  fireEvent.change(screen.getByPlaceholderText("John Doe"), { target: { value: "Pat Lee" } });
  fireEvent.change(screen.getByPlaceholderText("you@agency.com"), { target: { value: "pat@example.com" } });
  const [password, confirm] = screen.getAllByPlaceholderText("••••••••");
  fireEvent.change(password, { target: { value: "s3cret-pass!" } });
  fireEvent.change(confirm, { target: { value: "s3cret-pass!" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByText("Check your email!");
};

// The callback the check-email view registered, if any.
const authListener = (): AuthCallback | undefined => {
  const { calls } = onAuthStateChange.mock;
  return calls[calls.length - 1]?.[0];
};

describe("SignupPage privacy link", () => {
  it("opens the privacy policy in a new tab so the form is kept", async () => {
    getSession.mockResolvedValue(noSession);
    await renderSignup("/signup");

    const link = screen.getByRole("link", { name: "Privacy Policy" });
    expect(link.getAttribute("href")).toBe("/privacy");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });
});

describe("SignupPage email confirmation return", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue(noSession);
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: null });
    resend.mockResolvedValue({ data: {}, error: null });
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });
  });

  it("sends the confirmation link to /login with next", async () => {
    await renderSignup("/signup?next=%2Fpricing");
    await submitForm();

    expect(signUp).toHaveBeenCalledWith({
      email: "pat@example.com",
      password: "s3cret-pass!",
      options: {
        data: { full_name: "Pat Lee" },
        emailRedirectTo: `${window.location.origin}/login?next=%2Fpricing`,
      },
    });
  });

  it("never puts an unsafe next in the confirmation link", async () => {
    await renderSignup("/signup?next=https%3A%2F%2Fevil.example");
    await submitForm();

    expect(signUp.mock.calls[0][0].options.emailRedirectTo).toBe(
      `${window.location.origin}/login?next=%2Fdashboard`,
    );
  });

  it("uses the same return link when the email is resent", async () => {
    await renderSignup("/signup?next=%2Fad-accounts");
    await submitForm();

    fireEvent.click(screen.getByRole("button", { name: "Send it again" }));

    await waitFor(() => expect(resend).toHaveBeenCalledTimes(1));
    expect(resend).toHaveBeenCalledWith({
      type: "signup",
      email: "pat@example.com",
      options: { emailRedirectTo: `${window.location.origin}/login?next=%2Fad-accounts` },
    });
  });

  it("listens for sign-in only on the check-email view", async () => {
    await renderSignup("/signup?next=%2Fpricing");
    expect(onAuthStateChange).not.toHaveBeenCalled();

    await submitForm();
    expect(onAuthStateChange).toHaveBeenCalledTimes(1);
  });

  it("follows a sign-in from another tab to next", async () => {
    await renderSignup("/signup?next=%2Fad-accounts");
    await submitForm();

    act(() => authListener()?.("SIGNED_IN", userSession().data.session));

    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/ad-accounts"));
    expect(screen.getByText("Elsewhere")).toBeTruthy();
  });

  it("ignores events that are not a sign-in with a session", async () => {
    await renderSignup("/signup?next=%2Fpricing");
    await submitForm();

    act(() => {
      authListener()?.("INITIAL_SESSION", null);
      authListener()?.("SIGNED_OUT", null);
      authListener()?.("SIGNED_IN", null);
    });

    expect(screen.getByTestId("location").textContent).toBe("/signup?next=%2Fpricing");
    expect(screen.getByText("Check your email!")).toBeTruthy();
  });

  it("stops listening when the page unmounts", async () => {
    const view = await renderSignup("/signup?next=%2Fpricing");
    await submitForm();

    view.unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("SignupPage create account errors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue(noSession);
  });

  const createAccount = async (error: { message: string; status: number; code: string }) => {
    signUp.mockResolvedValue({ data: { user: null, session: null }, error });
    await renderSignup("/signup");
    fireEvent.change(screen.getByPlaceholderText("you@agency.com"), { target: { value: "pat@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  };

  it("says to try again later when sign-up is rate limited, and stays on the form", async () => {
    await createAccount({ message: "email rate limit exceeded", status: 429, code: "over_email_send_rate_limit" });

    expect(await screen.findByText("We can't send another email right now. Please try again later.")).toBeTruthy();
    expect(screen.queryByText("email rate limit exceeded")).toBeNull();
    expect(screen.queryByText("Check your email!")).toBeNull();
  });

  it("shows other sign-up errors unchanged", async () => {
    await createAccount({ message: "User already registered", status: 422, code: "user_already_exists" });

    expect(await screen.findByText("User already registered")).toBeTruthy();
  });
});

describe("SignupPage resend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue(noSession);
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: null });
    resend.mockResolvedValue({ data: {}, error: null });
    onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });
  });

  const sendAgain = () => fireEvent.click(screen.getByRole("button", { name: "Send it again" }));

  it("confirms a resend that Supabase accepted", async () => {
    await renderSignup("/signup");
    await submitForm();
    sendAgain();

    expect(await screen.findByText("Email sent!")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the error instead of a confirmation when the resend fails", async () => {
    resend.mockResolvedValue({ data: {}, error: { message: "Error sending confirmation email", status: 500 } });
    await renderSignup("/signup");
    await submitForm();
    sendAgain();

    expect((await screen.findByRole("alert")).textContent).toBe("Error sending confirmation email");
    expect(screen.queryByText("Email sent!")).toBeNull();
    expect(screen.getByRole("button", { name: "Send it again" })).toBeTruthy();
  });

  it("says to try again later when the resend is rate limited", async () => {
    resend.mockResolvedValue({ data: {}, error: { message: "email rate limit exceeded", status: 429 } });
    await renderSignup("/signup");
    await submitForm();
    sendAgain();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "We can't send another email right now. Please try again later.",
    );
    expect(screen.queryByText("Email sent!")).toBeNull();
  });

  it("clears the error once a retry is accepted", async () => {
    resend.mockResolvedValueOnce({ data: {}, error: { message: "email rate limit exceeded", status: 429 } });
    await renderSignup("/signup");
    await submitForm();
    sendAgain();
    await screen.findByRole("alert");
    sendAgain();

    expect(await screen.findByText("Email sent!")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
