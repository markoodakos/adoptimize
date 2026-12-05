// Text for an error from a Supabase auth call that sends an email. Rate limits are
// recognised by status or code, since the English message can change.

const RATE_LIMIT_CODES = ["over_email_send_rate_limit", "over_request_rate_limit"];

export const authErrorMessage = (error: { message: string; status?: number; code?: string }) =>
  error.status === 429 || RATE_LIMIT_CODES.includes(error.code ?? "")
    ? "We can't send another email right now. Please try again later."
    : error.message;
