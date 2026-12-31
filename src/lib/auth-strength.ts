import { SOCIAL_PROVIDERS, type Authenticator } from "@/lib/auth-providers";

export const MFA_ACR = "urn:mu-auth:acr:mfa";
export const RECENT_SIGN_IN_SECONDS = 10 * 60;

export type SessionAuth = { authenticator: Authenticator; amr: string[] };

export function requestsMfa(acrValues: string | null | undefined): boolean {
  return (acrValues ?? "").split(/\s+/).some((value) => value === MFA_ACR || value === "mfa");
}

export function satisfiesMfa(amr: readonly string[]): boolean {
  return amr.includes("mfa");
}

export function parseAmr(value: string | null | undefined): string[] {
  return (value ?? "").split(" ").filter(Boolean);
}

export function isRecentSignIn(authTime: Date | string | number | null | undefined, now = Date.now()): boolean {
  if (!authTime) {
    return false;
  }
  return now - new Date(authTime).getTime() <= RECENT_SIGN_IN_SECONDS * 1000;
}

export function passkeyAmr(userVerified: boolean): string[] {
  return userVerified ? ["pop", "mfa"] : ["pop"];
}

export function secondFactorAmr(method: "otp" | "passkey" | "totp" | "backup"): string[] {
  const second = { otp: "otp", passkey: "pop", totp: "otp", backup: "kba" }[method];
  return ["pwd", second, "mfa"];
}

/** Derives how a session was authenticated from the endpoint that created it. */
export function sessionAuthForPath(path: string, providerId?: string): SessionAuth | null {
  if (path.startsWith("/callback/")) {
    const provider = SOCIAL_PROVIDERS.find((item) => item.provider === providerId);
    return provider ? { authenticator: provider.authenticator, amr: [] } : null;
  }
  switch (path) {
    case "/sign-in/email":
    case "/sign-up/email":
      return { authenticator: "email-password", amr: ["pwd"] };
    case "/sign-in/child":
      return { authenticator: "username-password", amr: ["pwd"] };
    case "/sign-in/email-authenticator":
      return { authenticator: "email-authenticator", amr: ["otp"] };
    case "/sign-in/second-factor/otp":
      return { authenticator: "email-password", amr: secondFactorAmr("otp") };
    case "/two-factor/verify-totp":
      return { authenticator: "email-password", amr: secondFactorAmr("totp") };
    case "/two-factor/verify-backup-code":
      return { authenticator: "email-password", amr: secondFactorAmr("backup") };
    default:
      return path.startsWith("/email-challenge/") ? { authenticator: "otp", amr: ["otp"] } : null;
  }
}
