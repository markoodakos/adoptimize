import {
  OAUTH_RETURN_TTL_MS,
  clearOAuthReturn,
  peekOAuthReturn,
  safeNext,
  saveOAuthReturn,
  signInPath,
} from "./returnTo";

describe("safeNext", () => {
  it.each(["/dashboard", "/ad-accounts", "/campaigns", "/analytics", "/settings", "/pricing"])(
    "accepts the app route %s",
    (path) => {
      expect(safeNext(path)).toBe(path);
    },
  );

  it.each([
    null,
    undefined,
    "",
    "//evil.example",
    "https://evil.example/dashboard",
    "/dashboard?x=1",
    "/login",
    "/pricing?billing=success",
    "/privacy",
    "dashboard",
  ])("falls back to /dashboard for %s", (value) => {
    expect(safeNext(value)).toBe("/dashboard");
  });
});

describe("signInPath", () => {
  it("encodes a safe next", () => {
    expect(signInPath("/settings")).toBe("/login?next=%2Fsettings");
    expect(signInPath("/campaigns", "/signup")).toBe("/signup?next=%2Fcampaigns");
    expect(signInPath("/pricing", "/signup")).toBe("/signup?next=%2Fpricing");
  });

  it("never carries an unsafe next", () => {
    expect(signInPath("//evil.example")).toBe("/login?next=%2Fdashboard");
  });
});

describe("OAuth return path", () => {
  beforeEach(() => sessionStorage.clear());

  it("round-trips a saved page within the time limit", () => {
    saveOAuthReturn("/ad-accounts", 1_000);
    expect(peekOAuthReturn(1_000 + OAUTH_RETURN_TTL_MS)).toBe("/ad-accounts");
    clearOAuthReturn();
    expect(peekOAuthReturn(1_000)).toBeNull();
  });

  it("ignores an expired entry", () => {
    saveOAuthReturn("/ad-accounts", 1_000);
    expect(peekOAuthReturn(1_001 + OAUTH_RETURN_TTL_MS)).toBeNull();
  });

  it("saves only safe paths and rejects tampered storage", () => {
    saveOAuthReturn("https://evil.example", 1_000);
    expect(peekOAuthReturn(1_000)).toBe("/dashboard");
    sessionStorage.setItem("adoptimize-return-to", JSON.stringify({ path: "//evil.example", at: 1_000 }));
    expect(peekOAuthReturn(1_000)).toBeNull();
    sessionStorage.setItem("adoptimize-return-to", "not json");
    expect(peekOAuthReturn(1_000)).toBeNull();
  });
});
