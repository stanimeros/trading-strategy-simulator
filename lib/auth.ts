import crypto from "crypto";

export const AUTH_COOKIE_NAME = "auth";

// Derives a cookie value from the site password via HMAC rather than storing the
// password itself in the browser — same trust model as the password (only the server,
// which knows SITE_PASSWORD, can compute or verify this token), just without putting the
// literal secret in a cookie the browser holds onto for 30 days.
export function computeAuthToken(password: string): string {
  return crypto.createHmac("sha256", password).update("authenticated").digest("hex");
}
