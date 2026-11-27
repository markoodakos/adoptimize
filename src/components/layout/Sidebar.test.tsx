import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import Sidebar from "./Sidebar";
import StatCards from "@/components/dashboard/StatCards";
import { noSession, profilesQuery, subscription, userSession } from "@/test/supabaseMock";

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

const Location = () => {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
};

const renderAt = async (path: string, ui: React.ReactNode) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      {ui}
      <Location />
    </MemoryRouter>,
  );
  await act(async () => {});
};

describe("Sidebar user block", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    from.mockImplementation(profilesQuery({ id: "u", full_name: "Pat Lee", avatar_url: null, email: "pat@example.com" }));
    signOut.mockResolvedValue({ error: null });
  });

  it("shows a guest a Sign in button that returns to the current page", async () => {
    getSession.mockResolvedValue(noSession);
    await renderAt("/campaigns", <Sidebar isOpen onClose={() => {}} />);

    expect(screen.getByText("Guest")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(from).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByTestId("location").textContent).toBe("/login?next=%2Fcampaigns");
  });

  it("shows a signed-in user's name and signs out as before", async () => {
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    await renderAt("/dashboard", <Sidebar isOpen onClose={() => {}} />);

    expect(await screen.findByText("Pat Lee")).toBeTruthy();
    expect(screen.queryByText("Guest")).toBeNull();
    expect(from).toHaveBeenCalledWith("profiles");

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/login"));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe("Sidebar navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
    getSession.mockResolvedValue(noSession);
  });

  it("marks only the current page's item with aria-current", async () => {
    await renderAt("/campaigns", <Sidebar isOpen onClose={() => {}} />);

    expect(screen.getByRole("button", { name: "Campaigns" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Overview" }).hasAttribute("aria-current")).toBe(false);
  });
});

describe("Sidebar collapse", () => {
  const KEY = "adoptimize-sidebar-collapsed";

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    onAuthStateChange.mockReturnValue(subscription());
    getSession.mockResolvedValue(noSession);
  });

  it("starts open and remembers a collapse", async () => {
    await renderAt("/dashboard", <Sidebar isOpen onClose={() => {}} />);

    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(toggle);

    expect(localStorage.getItem(KEY)).toBe("1");
    const expand = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    // Labels stay as accessible names while visually hidden.
    expect(screen.getByRole("button", { name: "Campaigns" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();

    fireEvent.click(expand);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("starts collapsed when that was the stored choice", async () => {
    localStorage.setItem(KEY, "1");
    await renderAt("/dashboard", <Sidebar isOpen onClose={() => {}} />);

    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
  });

  it("shows no tooltip on a collapsed item", async () => {
    localStorage.setItem(KEY, "1");
    await renderAt("/dashboard", <Sidebar isOpen onClose={() => {}} />);

    const item = screen.getByRole("button", { name: "Campaigns" });
    fireEvent.pointerMove(item);
    fireEvent.focus(item);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("StatCards greeting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAuthStateChange.mockReturnValue(subscription());
  });

  it("welcomes a guest to the demo", async () => {
    getSession.mockResolvedValue(noSession);
    await renderAt("/dashboard", <StatCards />);
    expect(screen.getByText("Welcome to the AdOptimize demo.")).toBeTruthy();
  });

  it("welcomes a signed-in user back by name", async () => {
    getSession.mockResolvedValue(userSession({ full_name: "Pat Lee" }));
    await renderAt("/dashboard", <StatCards />);
    expect(screen.getByText("Welcome back, Pat Lee.")).toBeTruthy();
  });

  it("falls back to the email name", async () => {
    getSession.mockResolvedValue(userSession({}, "sam@example.com"));
    await renderAt("/dashboard", <StatCards />);
    expect(screen.getByText("Welcome back, sam.")).toBeTruthy();
  });
});
