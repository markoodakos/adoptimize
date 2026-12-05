import { authErrorMessage } from "./authErrors";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const RATE_LIMITED = "We can't send another email right now. Please try again later.";

describe("authErrorMessage", () => {
  it("recognises a rate limit by its 429 status", () => {
    expect(authErrorMessage({ message: "anything", status: 429 })).toBe(RATE_LIMITED);
  });

  it.each(["over_email_send_rate_limit", "over_request_rate_limit"])("recognises the %s code", (code) => {
    expect(authErrorMessage({ message: "anything", code })).toBe(RATE_LIMITED);
  });

  it("passes other errors through unchanged", () => {
    expect(authErrorMessage({ message: "User already registered", status: 422, code: "user_already_exists" })).toBe(
      "User already registered",
    );
  });

  it("goes by code and status, not by the English text", () => {
    expect(authErrorMessage({ message: "email rate limit exceeded", status: 500 })).toBe("email rate limit exceeded");
  });
});
