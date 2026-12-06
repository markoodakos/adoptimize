import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PrivacyPage from "./PrivacyPage";
import { noSession, subscription, userSession } from "@/test/supabaseMock";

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

const renderPage = async () => {
  render(
    <MemoryRouter initialEntries={["/privacy"]}>
      <PrivacyPage />
    </MemoryRouter>,
  );
  await act(async () => {});
};

describe("PrivacyPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The page scrolls to the top on mount; jsdom doesn't implement scrollTo.
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    getSession.mockResolvedValue(noSession);
    onAuthStateChange.mockReturnValue(subscription());
  });

  it("has the title, the date and the 12 numbered sections", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeTruthy();
    expect(screen.getByText("Last updated: 5 December 2026")).toBeTruthy();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toHaveLength(12);
    expect(headings[0]).toBe("1. Who runs AdOptimize");
    expect(headings[11]).toBe("12. Contact");
  });

  it("describes self-serve deletion in section 8 and section 6", async () => {
    await renderPage();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Settings → Danger Zone → Delete account");
    expect(text).toContain("from our database");
    expect(text).toContain("When you delete your account (section 8), this data is deleted immediately.");
    expect(text).not.toContain("Ask us to delete your account");
  });

  it("names Stripe as a recipient and covers test billing in sections 2, 4, 5, 6, 7 and 8", async () => {
    await renderPage();
    const text = document.body.textContent ?? "";
    expect(text).toContain("If you start a test subscription (Pro or Agency):");
    expect(text).toContain("We never see or store card numbers.");
    expect(text).toContain("Stripe test mode only");
    expect(text).toContain("Stripe (Stripe Payments Europe, Limited, Ireland)");
    expect(text).toContain("From us it receives only an internal user ID");
    expect(text).toContain("Vercel, OpenAI, Google, Stripe, Resend and Spaceship (Spacemail)");
    expect(text).toContain("Account data, usage counts and billing records");
    expect(text).toContain("AdOptimize's pages load no Stripe scripts.");
    expect(text).toContain("deletes your Stripe customer record");
  });

  it("names Resend for account emails and Spacemail for the contact mailbox", async () => {
    await renderPage();
    const text = document.body.textContent ?? "";
    expect(text).toContain("including sign-up confirmation and password-reset emails");
    expect(text).toContain("Resend (Plus Five Five, Inc., USA) — only for sign-up confirmation and password-reset emails.");
    expect(text).toContain("We don't track whether you open them or click the link.");
    expect(text).toContain("Spacemail (Spaceship, Inc., USA) — only if you email us.");
    expect(text).toContain("Resend keeps them and their delivery logs for 30 days");
    expect(text).toContain("Hosting, sign-in and email delivery logs are not part of your account");
  });

  it("gives the legal basis and retention for emails people send us", async () => {
    await renderPage();
    const text = document.body.textContent ?? "";
    expect(text).toContain("To answer you when you email us");
    expect(text).toContain("taking steps at your request before entering into a contract (Art. 6(1)(b) GDPR)");
    expect(text).toContain("our legitimate interest in responding to inquiries (Art. 6(1)(f) GDPR)");
    expect(text).toContain("Emails you send us: kept only for as long as necessary to respond to and follow up on");
    expect(text).toContain("unless the law requires us to keep them longer.");
    expect(text).toContain("Spacemail's backups may keep copies for up to 4 more weeks.");
  });

  it("scrolls to the top on mount", async () => {
    await renderPage();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("links the contact email with mailto", async () => {
    await renderPage();
    const links = screen.getAllByRole("link", { name: "marko@odako.dev" });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link.getAttribute("href")).toBe("mailto:marko@odako.dev");
  });

  it("opens azop.hr in a new tab", async () => {
    await renderPage();
    const link = screen.getByRole("link", { name: "azop.hr" });
    expect(link.getAttribute("href")).toBe("https://azop.hr");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("sends signed-out visitors back to home", async () => {
    await renderPage();
    expect(screen.getByRole("link", { name: "← Back to home" }).getAttribute("href")).toBe("/");
  });

  it("sends signed-in users back to the dashboard", async () => {
    getSession.mockResolvedValue(userSession());
    await renderPage();
    expect(screen.getByRole("link", { name: "← Back to dashboard" }).getAttribute("href")).toBe("/dashboard");
  });
});
