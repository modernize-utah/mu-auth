import { createHash, timingSafeEqual } from "node:crypto";

const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43,128}$/;
import { requestsMfa } from "@/lib/auth-strength";

/** Lets a mobile client call the password, pincode, username, and child-account APIs. */
export const ACCOUNT_SCOPE = "account";
const SCOPES = new Set(["openid", "profile", "email", ACCOUNT_SCOPE]);

export type OauthError = {
  ok: false;
  error: "invalid_request" | "unsupported_response_type" | "invalid_scope" | "invalid_grant" | "invalid_client";
  description: string;
};

export type AuthorizeRequest = {
  responseType: "code";
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  state: string;
  scope: string;
  nonce: string | null;
  prompt?: "login" | "create" | null;
  maxAge?: number | null;
  loginHint?: string | null;
  requireMfa?: boolean;
  iosPlatform?: boolean;
};

export type AuthorizeInput = {
  responseType?: string | null;
  clientId?: string | null;
  redirectUri?: string | null;
  codeChallenge?: string | null;
  codeChallengeMethod?: string | null;
  state?: string | null;
  scope?: string | null;
  nonce?: string | null;
  prompt?: string | null;
  maxAge?: string | null;
  loginHint?: string | null;
  acrValues?: string | null;
  platform?: string | null;
};

function invalid(description: string, error: OauthError["error"] = "invalid_request"): OauthError {
  return { ok: false, error, description };
}

export function normalizeScope(scope: string | null | undefined): { ok: true; scope: string } | OauthError {
  const requested = (scope && scope.trim() ? scope : "openid profile email")
    .split(/\s+/)
    .filter(Boolean);
  if (requested.length === 0 || requested.some((item) => !SCOPES.has(item))) {
    return invalid("Scope is not supported", "invalid_scope");
  }
  return { ok: true, scope: [...new Set(requested)].join(" ") };
}

export function validateAuthorizeRequest(input: AuthorizeInput): { ok: true; value: AuthorizeRequest } | OauthError {
  if (!input.responseType) {
    return invalid("response_type is required");
  }
  if (input.responseType !== "code") {
    return invalid("Only the authorization code response is supported", "unsupported_response_type");
  }
  if (!input.clientId?.trim()) {
    return invalid("client_id is required");
  }
  if (!input.redirectUri?.trim()) {
    return invalid("redirect_uri is required");
  }
  if (!input.state?.trim() || input.state.length > 512) {
    return invalid("state is required");
  }
  if (!input.codeChallenge || !CHALLENGE.test(input.codeChallenge)) {
    return invalid("code_challenge must be a S256 challenge");
  }
  if (input.codeChallengeMethod !== "S256") {
    return invalid("code_challenge_method must be S256");
  }
  const scope = normalizeScope(input.scope);
  if (!scope.ok) {
    return scope;
  }
  const nonce = input.nonce?.trim() || null;
  if (nonce && nonce.length > 512) {
    return invalid("nonce is too long");
  }
  const prompts = (input.prompt ?? "").split(/\s+/).filter(Boolean);
  const prompt = prompts.includes("create") ? "create" : prompts.includes("login") ? "login" : null;
  const rawMaxAge = input.maxAge?.trim() ?? "";
  if (rawMaxAge && !/^\d{1,9}$/.test(rawMaxAge)) {
    return invalid("max_age must be a number of seconds");
  }
  const loginHint = input.loginHint?.trim() || null;
  if (loginHint && loginHint.length > 320) {
    return invalid("login_hint is too long");
  }
  return {
    ok: true,
    value: {
      prompt,
      maxAge: rawMaxAge ? Number(rawMaxAge) : null,
      loginHint,
      requireMfa: requestsMfa(input.acrValues),
      iosPlatform: input.platform?.trim().toLowerCase() === "ios",
      responseType: "code",
      clientId: input.clientId.trim(),
      redirectUri: input.redirectUri.trim(),
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: "S256",
      state: input.state,
      scope: scope.scope,
      nonce,
    },
  };
}

export function verifyCodeChallenge(verifier: string, challenge: string): boolean {
  if (!VERIFIER.test(verifier) || !CHALLENGE.test(challenge)) {
    return false;
  }
  const digest = createHash("sha256").update(verifier).digest("base64url");
  const left = Buffer.from(digest);
  const right = Buffer.from(challenge);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

export type AuthorizationCodeGrant = {
  grantType: "authorization_code";
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string | null;
  codeVerifier: string;
};

export type RefreshTokenGrant = {
  grantType: "refresh_token";
  refreshToken: string;
  clientId: string;
  clientSecret: string | null;
};

export function parseTokenRequest(
  params: URLSearchParams,
): { ok: true; value: AuthorizationCodeGrant | RefreshTokenGrant } | OauthError {
  const grantType = params.get("grant_type");
  const clientId = params.get("client_id")?.trim() ?? "";
  const clientSecret = params.get("client_secret");
  if (!clientId) {
    return invalid("client_id is required", "invalid_client");
  }
  if (grantType === "authorization_code") {
    const code = params.get("code")?.trim() ?? "";
    const redirectUri = params.get("redirect_uri")?.trim() ?? "";
    const codeVerifier = params.get("code_verifier")?.trim() ?? "";
    if (!code || !redirectUri || !codeVerifier) {
      return invalid("code, redirect_uri, and code_verifier are required");
    }
    return {
      ok: true,
      value: {
        grantType,
        code,
        redirectUri,
        clientId,
        clientSecret,
        codeVerifier,
      },
    };
  }
  if (grantType === "refresh_token") {
    const refreshToken = params.get("refresh_token")?.trim() ?? "";
    if (!refreshToken) {
      return invalid("refresh_token is required");
    }
    return { ok: true, value: { grantType, refreshToken, clientId, clientSecret } };
  }
  return invalid("grant_type must be authorization_code or refresh_token");
}

export function authorizationRedirect(redirectUri: string, query: Record<string, string>): string {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  return url.href;
}
