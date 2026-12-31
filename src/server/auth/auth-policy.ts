import { isRecentSignIn, sessionAuthForPath, type SessionAuth } from "@/lib/auth-strength";
import { restrictedChildMustUseChildSignIn } from "@/server/auth/child-accounts";
import { HttpError } from "@/server/http/errors";

export const RECENT_SIGN_IN_MESSAGE = "For your security, sign in again to continue.";

export type StoredSessionAuth = { authenticator: string | null; amr: string | null; authTime: Date | null };

export function requireRecentSignIn(authTime: Date | null | undefined) {
  if (!isRecentSignIn(authTime)) {
    throw new HttpError(RECENT_SIGN_IN_MESSAGE, 403, "RECENT_SIGN_IN_REQUIRED");
  }
}

/** Paths where Better Auth may replace the session of someone already signed in. */
export function mayReplaceSession(path: string) {
  return path === "/change-password" || path.startsWith("/two-factor/") || path === "/passkey/verify-registration";
}

export function sessionAuthRecord(input: {
  path: string;
  providerId?: string;
  prepared?: SessionAuth | null;
  previous?: StoredSessionAuth | null;
  now?: Date;
}): StoredSessionAuth {
  const { path, previous } = input;
  if (previous) {
    const enrolled = path === "/two-factor/verify-totp" && previous.amr === "pwd" && isRecentSignIn(previous.authTime);
    return {
      authenticator: previous.authenticator,
      amr: enrolled ? "pwd otp mfa" : previous.amr,
      authTime: previous.authTime,
    };
  }
  const auth = input.prepared ?? sessionAuthForPath(path, input.providerId);
  if (!auth) {
    return { authenticator: null, amr: null, authTime: null };
  }
  return { authenticator: auth.authenticator, amr: auth.amr.join(" "), authTime: input.now ?? new Date() };
}

type TokenFields = {
  providerId?: string;
  accessToken?: string | null;
  refreshToken?: string | null;
  idToken?: string | null;
  accessTokenExpiresAt?: Date | null;
  refreshTokenExpiresAt?: Date | null;
};

/** Keeps only the Apple refresh token, which is needed to revoke access on deletion. */
export function retainedProviderTokens<T extends TokenFields>(account: T): T {
  if (!account.providerId || account.providerId === "credential") {
    return account;
  }
  const cleared = { ...account, accessToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null };
  return account.providerId === "apple" ? cleared : { ...cleared, refreshToken: null };
}

export function providerAdmission(input: {
  providerId: string;
  providerEmail: string | undefined;
  explicitLink: boolean;
  account: { email: string; parentUserId: string | null; allowOauth: boolean; factorProvider: boolean } | null;
}): { error: string } | undefined {
  const { account } = input;
  if (!account) {
    return undefined;
  }
  if (restrictedChildMustUseChildSignIn(account)) {
    return { error: "child_sign_in_required" };
  }
  if (input.explicitLink) {
    const same = input.providerEmail?.toLowerCase() === account.email.toLowerCase();
    return same || input.providerId === "apple" ? undefined : { error: "email_does_not_match" };
  }
  return account.factorProvider ? undefined : { error: "factor_disabled" };
}

/** Reads the state from a provider callback that is about to be processed. */
export function callbackState(request: Request | undefined): string | null {
  if (!request || request.method !== "GET") {
    return null;
  }
  const url = new URL(request.url);
  return url.pathname.includes("/callback/") ? url.searchParams.get("state") : null;
}

export function isExplicitLinkState(value: string | null | undefined) {
  try {
    return Boolean((JSON.parse(value ?? "") as { link?: { userId?: string } }).link?.userId);
  } catch {
    return false;
  }
}

export function canDisconnectProvider(input: { otherProviders: number; password: boolean; passkey: boolean; emailCode: boolean }) {
  return input.otherProviders > 0 || input.password || input.passkey || input.emailCode;
}
