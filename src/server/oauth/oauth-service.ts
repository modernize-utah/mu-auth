import { createHmac, randomBytes } from "node:crypto";
import { isAuthenticator, SOCIAL_PROVIDERS } from "@/lib/auth-providers";
import { MFA_ACR, parseAmr, satisfiesMfa } from "@/lib/auth-strength";
import {
  callbackAllowed,
  emailAllowed,
  mobileCallbackAllowed,
  normalizeCallback,
  normalizeMobileCallback,
} from "@/server/accounts/account-policy";
import { safeEqual, sha256 } from "@/server/oauth/hash";
import { signJwt, signRs256, verifyJwt, verifyRs256Hint, type AccessClaims, type SigningKey } from "@/server/oauth/jwt";
import {
  ACCOUNT_SCOPE,
  authorizationRedirect,
  verifyCodeChallenge,
  type AuthorizeRequest,
} from "@/server/oauth/oauth-rules";

const ID_TTL_SECONDS = 15 * 60;
const MOBILE_ACCESS_TTL_SECONDS = 15 * 60;
const CODE_TTL_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_TTL_MS = 30 * DAY_MS;
const SESSION_TTL_MS = 30 * DAY_MS;
const MOBILE_SESSION_MAX_MS = 90 * DAY_MS;
const REFRESH_RETRY_MS = 30 * 1000;
/** Allows for the time spent on the consent screen after a forced sign-in. */
const LOGIN_GRACE_SECONDS = 10 * 60;

export type OauthAccount = {
  id: string;
  clientId: string;
  clientSecretHash: string | null;
  title: string;
  domains: string[];
  callbacks: string[];
  allowlist: string[];
  mobile?: boolean;
  accountScope?: boolean;
  iosLoginMode?: boolean;
  hideSocialLogin?: boolean;
};

type SessionAuthFields = {
  clientId?: string | null;
  amr?: string | null;
  authTime?: Date | null;
};

export type PortalSessionRecord = SessionAuthFields & {
  id: string;
  accountId: string;
  userId: string;
  authenticator: string;
  createdAt?: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};

export type StoredCode = {
  accountId: string;
  userId: string;
  sessionId: string;
  authenticator: string;
  redirectUri: string;
  codeChallenge: string;
  scope: string;
  nonce: string | null;
  clientId: string;
  expiresAt: Date;
};

export type StoredRefresh = {
  accountId: string;
  userId: string;
  sessionId: string;
  authenticator: string;
  familyId: string;
  scope: string;
  nonce: string | null;
  clientId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  rotatedAt?: Date | null;
};

export type DirectoryUser = { id: string; email: string; name: string; emailVerified?: boolean; childAccount?: boolean };

export type OauthRepository = {
  findAccountByClientId(clientId: string): Promise<OauthAccount | null>;
  createSession(
    input: SessionAuthFields & {
      accountId: string;
      userId: string;
      authenticator: string;
      expiresAt: Date;
      ipAddress: string | null;
      userAgent: string | null;
    },
  ): Promise<PortalSessionRecord>;
  findSession(sessionId: string, accountId: string): Promise<PortalSessionRecord | null>;
  revokeSession(sessionId: string, accountId: string): Promise<void>;
  saveCode(input: StoredCode & { codeHash: string }): Promise<void>;
  consumeCode(codeHash: string, now: Date): Promise<StoredCode | null>;
  saveRefresh(input: StoredRefresh & { tokenHash: string }): Promise<void>;
  findRefresh(tokenHash: string): Promise<StoredRefresh | null>;
  revokeRefreshFamily(accountId: string, familyId: string): Promise<void>;
  /** Replaces one live refresh token and extends its session in a single step. False when another request won. */
  rotateRefresh?(input: { tokenHash: string; now: Date; next: StoredRefresh & { tokenHash: string } }): Promise<boolean>;
  findUser(userId: string): Promise<DirectoryUser | null>;
};

export type TokenResult = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  id_token: string;
  scope: string;
};

export type UserInfoProfile = {
  sub: string;
  email?: string;
  name?: string;
  account_id: string;
  authenticator: string;
  email_verified?: boolean;
  child_account?: boolean;
  amr?: string[];
  acr?: string;
  auth_time?: number;
};

export type OauthFailure = { ok: false; error: string; description: string; status: number };

export type AuthorizeMeta = {
  ipAddress?: string | null;
  userAgent?: string | null;
  amr?: string[];
  authTime?: Date | null;
};

function fail(error: string, description: string, status = 400): OauthFailure {
  return { ok: false, error, description, status };
}

function secretMatches(account: OauthAccount, clientSecret: string | null): boolean {
  if (!account.clientSecretHash) {
    return true;
  }
  if (!clientSecret) {
    return false;
  }
  return safeEqual(sha256(clientSecret), account.clientSecretHash);
}

function scopes(scope: string) {
  return new Set(scope.split(" "));
}

function newRefreshToken() {
  return `mur_${randomBytes(32).toString("base64url")}`;
}

export function redirectAllowed(account: OauthAccount, redirectUri: string) {
  return account.mobile
    ? mobileCallbackAllowed(account.callbacks, account.domains, redirectUri)
    : callbackAllowed(account.callbacks, account.domains, redirectUri);
}

/** Whether the browser session is too old or too weak for this authorize request. */
export function reauthenticationNeeded(
  request: Pick<AuthorizeRequest, "prompt" | "maxAge" | "requireMfa">,
  session: { amr?: string[]; authTime?: Date | null },
  now: Date,
  phase: "start" | "approve",
): "login" | "mfa" | null {
  if (request.requireMfa && !satisfiesMfa(session.amr ?? [])) {
    return "mfa";
  }
  const age = session.authTime ? (now.getTime() - session.authTime.getTime()) / 1000 : Infinity;
  const limit = request.prompt === "login" ? 0 : (request.maxAge ?? null);
  if (limit === null) {
    return null;
  }
  const allowed = phase === "approve" ? Math.max(limit, LOGIN_GRACE_SECONDS) : limit;
  return age > allowed ? "login" : null;
}

export function createOauthService(
  repository: OauthRepository,
  options: { secret: string; issuer: string; now?: () => Date; signingKey?: () => Promise<SigningKey> },
) {
  const now = options.now ?? (() => new Date());

  function redirectWith(redirectUri: string, query: Record<string, string>) {
    return authorizationRedirect(redirectUri, { ...query, iss: options.issuer });
  }

  function authClaims(session: PortalSessionRecord) {
    const amr = parseAmr(session.amr);
    return {
      ...(amr.length ? { amr } : {}),
      ...(satisfiesMfa(amr) ? { acr: MFA_ACR } : {}),
      ...(session.authTime ? { auth_time: Math.floor(session.authTime.getTime() / 1000) } : {}),
    };
  }

  function successorOf(refreshToken: string) {
    return `mur_${createHmac("sha256", options.secret).update(`refresh:${refreshToken}`).digest("base64url")}`;
  }

  async function issueTokens(input: {
    user: DirectoryUser;
    account: OauthAccount;
    session: PortalSessionRecord;
    scope: string;
    nonce: string | null;
    refreshToken?: string;
  }): Promise<TokenResult> {
    const granted = scopes(input.scope);
    const mobile = Boolean(input.account.mobile);
    const claims: AccessClaims = {
      sub: input.user.id,
      email: !mobile || granted.has("email") ? input.user.email : "",
      name: !mobile || granted.has("profile") ? input.user.name : "",
      accountId: input.account.id,
      sessionId: input.session.id,
      authenticator: input.session.authenticator,
      scope: input.scope,
      clientId: input.account.clientId,
      nonce: input.nonce,
      ...authClaims(input.session),
      ...(input.user.emailVerified !== undefined && (!mobile || granted.has("email")) ? { email_verified: input.user.emailVerified } : {}),
      ...(input.user.childAccount !== undefined ? { child_account: input.user.childAccount } : {}),
      ...(mobile ? { mobile: true } : {}),
    };
    const refreshToken = input.refreshToken ?? newRefreshToken();
    const issuedAt = now();
    const remaining = Math.max(1, Math.floor((input.session.expiresAt.getTime() - issuedAt.getTime()) / 1000));
    const accessTtlSeconds = mobile ? Math.min(MOBILE_ACCESS_TTL_SECONDS, remaining) : remaining;
    const base = { secret: options.secret, issuer: options.issuer, now: issuedAt };

    let idToken: string;
    if (mobile) {
      if (!options.signingKey) {
        throw new Error("No signing key is available for mobile ID tokens");
      }
      const { email, name, nonce, ...rest }: Partial<AccessClaims> = claims;
      delete rest.scope;
      delete rest.mobile;
      idToken = signRs256(
        {
          ...rest,
          ...(granted.has("email") ? { email } : {}),
          ...(granted.has("profile") ? { name } : {}),
          ...(nonce ? { nonce } : {}),
        },
        await options.signingKey(),
        { issuer: options.issuer, audience: input.account.clientId, ttlSeconds: ID_TTL_SECONDS, now: issuedAt },
      );
    } else {
      idToken = signJwt(claims, { ...base, ttlSeconds: ID_TTL_SECONDS, typ: "id" });
    }
    return {
      access_token: signJwt(claims, { ...base, ttlSeconds: accessTtlSeconds, typ: "access" }),
      id_token: idToken,
      refresh_token: refreshToken,
      token_type: "Bearer",
      expires_in: accessTtlSeconds,
      scope: input.scope,
    };
  }

  function sessionIsActive(session: PortalSessionRecord | null, accountId: string, userId?: string, authenticator?: string) {
    if (!session || session.revokedAt || session.expiresAt <= now() || session.accountId !== accountId) {
      return false;
    }
    if (userId && session.userId !== userId) {
      return false;
    }
    if (authenticator && session.authenticator !== authenticator) {
      return false;
    }
    return true;
  }

  async function revokeFamily(current: StoredRefresh) {
    await repository.revokeRefreshFamily(current.accountId, current.familyId);
    await repository.revokeSession(current.sessionId, current.accountId);
    return fail("invalid_grant", "Refresh token has already been used");
  }

  async function refreshMobile(refreshToken: string, current: StoredRefresh, account: OauthAccount) {
    const rotate = repository.rotateRefresh;
    if (!rotate) {
      return fail("server_error", "Refresh rotation is unavailable", 500);
    }
    const tokenHash = sha256(refreshToken);
    const next = successorOf(refreshToken);
    let stored = current;
    if (!stored.revokedAt) {
      if (stored.expiresAt <= now()) {
        return fail("invalid_grant", "Refresh token is no longer valid");
      }
      const session = await repository.findSession(stored.sessionId, account.id);
      if (!session || !sessionIsActive(session, account.id)) {
        return fail("invalid_grant", "Session is no longer active");
      }
      const at = now();
      const cap = (session.createdAt ?? at).getTime() + MOBILE_SESSION_MAX_MS;
      const expiresAt = new Date(Math.min(at.getTime() + SESSION_TTL_MS, cap));
      const won = await rotate({ tokenHash, now: at, next: { ...stored, revokedAt: null, rotatedAt: null, expiresAt, tokenHash: sha256(next) } });
      if (!won) {
        stored = (await repository.findRefresh(tokenHash)) ?? stored;
        if (!stored.revokedAt) {
          return fail("invalid_grant", "Refresh token is no longer valid");
        }
      }
    }
    if (stored.revokedAt) {
      const withinRetry = stored.rotatedAt && now().getTime() - stored.rotatedAt.getTime() <= REFRESH_RETRY_MS;
      const successor = withinRetry ? await repository.findRefresh(sha256(next)) : null;
      if (!successor || successor.revokedAt) {
        return revokeFamily(stored);
      }
    }
    const session = await repository.findSession(stored.sessionId, account.id);
    if (!session || !sessionIsActive(session, account.id)) {
      return fail("invalid_grant", "Session is no longer active");
    }
    const user = await repository.findUser(stored.userId);
    if (!user) {
      return fail("invalid_grant", "User no longer exists");
    }
    const scope = account.accountScope ? stored.scope : stored.scope.split(" ").filter((item) => item !== ACCOUNT_SCOPE).join(" ");
    return { ok: true as const, token: await issueTokens({ user, account, session, scope, nonce: stored.nonce, refreshToken: next }) };
  }

  return {
    async authorize(
      request: AuthorizeRequest,
      user: DirectoryUser,
      authenticator: string,
      meta: AuthorizeMeta = {},
    ): Promise<{ ok: true; redirectTo: string; sessionId: string } | OauthFailure> {
      const account = await repository.findAccountByClientId(request.clientId);
      if (!account || account.clientId !== request.clientId) {
        return fail("invalid_client", "Unknown client", 401);
      }
      if (!redirectAllowed(account, request.redirectUri)) {
        return fail("invalid_request", "redirect_uri is not registered for this account");
      }
      if (scopes(request.scope).has(ACCOUNT_SCOPE) && !(account.mobile && account.accountScope)) {
        return fail("invalid_scope", "The account scope is not enabled for this client");
      }
      if (!isAuthenticator(authenticator)) {
        return fail("invalid_request", "Unknown sign-in method");
      }
      if (account.hideSocialLogin && SOCIAL_PROVIDERS.some((item) => item.authenticator === authenticator)) {
        return fail("login_required", "This application does not accept social sign-in");
      }
      const needed = reauthenticationNeeded(request, meta, now(), "approve");
      if (needed) {
        return fail("login_required", needed === "mfa" ? "Multi-factor sign-in is required" : "A recent sign-in is required");
      }
      if (!emailAllowed(account.allowlist, user.email)) {
        return fail("access_denied", "This email is not allowed to access the account", 403);
      }
      const createdAt = now();
      const session = await repository.createSession({
        accountId: account.id,
        userId: user.id,
        authenticator,
        expiresAt: new Date(createdAt.getTime() + SESSION_TTL_MS),
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        clientId: account.clientId,
        amr: meta.amr?.join(" ") || null,
        authTime: meta.authTime ?? null,
      });
      if (session.accountId !== account.id || session.userId !== user.id || session.authenticator !== authenticator) {
        return fail("server_error", "Session was not stored for this account", 500);
      }
      const code = `mucode_${randomBytes(32).toString("base64url")}`;
      const redirectUri = account.mobile ? normalizeMobileCallback(request.redirectUri) : normalizeCallback(request.redirectUri);
      await repository.saveCode({
        accountId: account.id,
        userId: user.id,
        sessionId: session.id,
        authenticator,
        redirectUri,
        codeChallenge: request.codeChallenge,
        scope: request.scope,
        nonce: request.nonce,
        clientId: account.clientId,
        expiresAt: new Date(createdAt.getTime() + CODE_TTL_MS),
        codeHash: sha256(code),
      });
      return {
        ok: true,
        sessionId: session.id,
        redirectTo: redirectWith(redirectUri, { code, state: request.state }),
      };
    },

    /** Builds an error redirect, only when the callback belongs to the client. */
    async errorRedirect(request: AuthorizeRequest, error: string, description: string): Promise<string | null> {
      const account = await repository.findAccountByClientId(request.clientId);
      if (!account || !redirectAllowed(account, request.redirectUri)) {
        return null;
      }
      return redirectWith(request.redirectUri, { error, error_description: description, state: request.state });
    },

    /** Resolves where to send the browser after logout. */
    async logoutRedirect(input: { clientId: string | null; idTokenHint: string | null; redirectUri: string | null; state: string | null }): Promise<string | null> {
      let clientId = input.clientId;
      if (input.idTokenHint) {
        const legacy = verifyJwt(input.idTokenHint, options.secret, { issuer: options.issuer, typ: "id", ignoreExpiration: true });
        const keys = !legacy && options.signingKey ? [(await options.signingKey()).publicJwk] : [];
        const hinted = legacy?.aud ?? verifyRs256Hint(input.idTokenHint, keys, options.issuer)?.aud ?? null;
        if (!hinted || (clientId && clientId !== hinted)) {
          return null;
        }
        clientId = hinted;
      }
      if (!clientId || !input.redirectUri) {
        return null;
      }
      const account = await repository.findAccountByClientId(clientId).catch(() => null);
      if (!account || !redirectAllowed(account, input.redirectUri)) {
        return null;
      }
      return authorizationRedirect(input.redirectUri, input.state ? { state: input.state } : {});
    },

    async exchangeAuthorizationCode(input: {
      code: string;
      redirectUri: string;
      clientId: string;
      clientSecret: string | null;
      codeVerifier: string;
    }): Promise<{ ok: true; token: TokenResult } | OauthFailure> {
      const consumed = await repository.consumeCode(sha256(input.code), now());
      if (!consumed) {
        return fail("invalid_grant", "Authorization code is invalid or expired");
      }
      const account = await repository.findAccountByClientId(input.clientId);
      if (!account || account.id !== consumed.accountId || account.clientId !== consumed.clientId) {
        return fail("invalid_grant", "Authorization code was issued to another client");
      }
      if (!secretMatches(account, input.clientSecret)) {
        return fail("invalid_client", "Client authentication failed", 401);
      }
      let redirectUri: string;
      try {
        redirectUri = new URL(input.redirectUri).href;
      } catch {
        return fail("invalid_grant", "redirect_uri does not match");
      }
      if (redirectUri !== consumed.redirectUri) {
        return fail("invalid_grant", "redirect_uri does not match");
      }
      if (!verifyCodeChallenge(input.codeVerifier, consumed.codeChallenge)) {
        return fail("invalid_grant", "code_verifier does not match the code challenge");
      }
      const session = await repository.findSession(consumed.sessionId, account.id);
      if (!session || !sessionIsActive(session, account.id)) {
        return fail("invalid_grant", "Session is no longer active");
      }
      const user = await repository.findUser(consumed.userId);
      if (!user) {
        return fail("invalid_grant", "User no longer exists");
      }
      const token = await issueTokens({
        user,
        account,
        session,
        scope: consumed.scope,
        nonce: consumed.nonce,
      });
      await repository.saveRefresh({
        accountId: account.id,
        userId: user.id,
        sessionId: session.id,
        authenticator: session.authenticator,
        familyId: `family_${randomBytes(12).toString("base64url")}`,
        scope: consumed.scope,
        nonce: consumed.nonce,
        clientId: account.clientId,
        expiresAt: new Date(now().getTime() + REFRESH_TTL_MS),
        revokedAt: null,
        tokenHash: sha256(token.refresh_token),
      });
      return { ok: true, token };
    },

    async refresh(input: {
      refreshToken: string;
      clientId: string;
      clientSecret: string | null;
    }): Promise<{ ok: true; token: TokenResult } | OauthFailure> {
      const current = await repository.findRefresh(sha256(input.refreshToken));
      if (!current) {
        return fail("invalid_grant", "Refresh token is invalid");
      }
      const account = await repository.findAccountByClientId(input.clientId);
      if (!account || account.id !== current.accountId || account.clientId !== current.clientId) {
        return fail("invalid_grant", "Refresh token was issued to another client");
      }
      if (account.mobile) {
        return refreshMobile(input.refreshToken, current, account);
      }
      if (current.revokedAt) {
        return revokeFamily(current);
      }
      if (!secretMatches(account, input.clientSecret) || current.expiresAt <= now()) {
        return fail("invalid_grant", "Refresh token is no longer valid");
      }
      const session = await repository.findSession(current.sessionId, account.id);
      if (!session || !sessionIsActive(session, account.id)) {
        return fail("invalid_grant", "Session is no longer active");
      }
      const user = await repository.findUser(current.userId);
      if (!user) {
        return fail("invalid_grant", "User no longer exists");
      }
      await repository.revokeRefreshFamily(account.id, current.familyId);
      const token = await issueTokens({
        user,
        account,
        session,
        scope: current.scope,
        nonce: current.nonce,
      });
      await repository.saveRefresh({
        ...current,
        revokedAt: null,
        expiresAt: new Date(now().getTime() + REFRESH_TTL_MS),
        tokenHash: sha256(token.refresh_token),
      });
      return { ok: true, token };
    },

    /**
     * Reads the person behind an access token. By default this guards the credential APIs,
     * which mobile tokens may reach only with the account scope. `profileOnly` skips that check.
     */
    async userInfo(accessToken: string, use: { profileOnly?: boolean } = {}): Promise<{ ok: true; profile: UserInfoProfile } | OauthFailure> {
      const claims = verifyJwt(accessToken, options.secret, {
        issuer: options.issuer,
        typ: "access",
        now: now(),
        ignoreExpiration: true,
      });
      if (!claims) {
        return fail("invalid_token", "Access token is invalid", 401);
      }
      const granted = scopes(claims.scope ?? "");
      if (claims.mobile) {
        if (claims.exp <= Math.floor(now().getTime() / 1000)) {
          return fail("invalid_token", "Access token has expired", 401);
        }
        if (!use.profileOnly) {
          const account = granted.has(ACCOUNT_SCOPE) ? await repository.findAccountByClientId(claims.clientId) : null;
          if (!account?.accountScope) {
            return fail("insufficient_scope", "This token cannot manage account credentials", 403);
          }
        }
      }
      const session = await repository.findSession(claims.sessionId, claims.accountId);
      if (!sessionIsActive(session, claims.accountId, claims.sub, claims.authenticator)) {
        return fail("invalid_token", "Session is no longer active", 401);
      }
      const showEmail = !claims.mobile || granted.has("email");
      const showName = !claims.mobile || granted.has("profile");
      return {
        ok: true,
        profile: {
          sub: claims.sub,
          ...(showEmail ? { email: claims.email } : {}),
          ...(showName ? { name: claims.name } : {}),
          account_id: claims.accountId,
          authenticator: claims.authenticator,
          ...(claims.email_verified !== undefined ? { email_verified: claims.email_verified } : {}),
          ...(claims.child_account !== undefined ? { child_account: claims.child_account } : {}),
          ...(claims.amr ? { amr: claims.amr } : {}),
          ...(claims.acr ? { acr: claims.acr } : {}),
          ...(claims.auth_time ? { auth_time: claims.auth_time } : {}),
        },
      };
    },

    async revoke(token: string, clientId: string, clientSecret: string | null): Promise<OauthFailure | { ok: true }> {
      const account = await repository.findAccountByClientId(clientId);
      if (!account || !secretMatches(account, clientSecret)) {
        return fail("invalid_client", "Client authentication failed", 401);
      }
      const refresh = await repository.findRefresh(sha256(token));
      if (refresh && refresh.accountId === account.id && refresh.clientId === account.clientId) {
        await repository.revokeRefreshFamily(account.id, refresh.familyId);
        await repository.revokeSession(refresh.sessionId, account.id);
        return { ok: true };
      }
      const access = verifyJwt(token, options.secret, {
        issuer: options.issuer,
        typ: "access",
        now: now(),
        ignoreExpiration: true,
      });
      if (access && access.clientId === account.clientId && access.accountId === account.id) {
        await repository.revokeSession(access.sessionId, account.id);
      }
      return { ok: true };
    },
  };
}

export type OauthService = ReturnType<typeof createOauthService>;
