import { randomBytes } from "node:crypto";
import { isAuthenticator } from "@/lib/auth-providers";
import {
  callbackAllowed,
  emailAllowed,
  normalizeCallback,
} from "@/server/accounts/account-policy";
import { safeEqual, sha256 } from "@/server/oauth/hash";
import { signJwt, verifyJwt, type AccessClaims } from "@/server/oauth/jwt";
import {
  authorizationRedirect,
  verifyCodeChallenge,
  type AuthorizeRequest,
} from "@/server/oauth/oauth-rules";

const ID_TTL_SECONDS = 15 * 60;
const CODE_TTL_MS = 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type OauthAccount = {
  id: string;
  clientId: string;
  clientSecretHash: string | null;
  title: string;
  domains: string[];
  callbacks: string[];
  allowlist: string[];
};

export type PortalSessionRecord = {
  id: string;
  accountId: string;
  userId: string;
  authenticator: string;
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
};

export type DirectoryUser = { id: string; email: string; name: string };

export type OauthRepository = {
  findAccountByClientId(clientId: string): Promise<OauthAccount | null>;
  createSession(input: {
    accountId: string;
    userId: string;
    authenticator: string;
    expiresAt: Date;
    ipAddress: string | null;
    userAgent: string | null;
  }): Promise<PortalSessionRecord>;
  findSession(sessionId: string, accountId: string): Promise<PortalSessionRecord | null>;
  revokeSession(sessionId: string, accountId: string): Promise<void>;
  saveCode(input: StoredCode & { codeHash: string }): Promise<void>;
  consumeCode(codeHash: string, now: Date): Promise<StoredCode | null>;
  saveRefresh(input: StoredRefresh & { tokenHash: string }): Promise<void>;
  findRefresh(tokenHash: string): Promise<StoredRefresh | null>;
  revokeRefreshFamily(accountId: string, familyId: string): Promise<void>;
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

export type OauthFailure = { ok: false; error: string; description: string; status: number };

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

export function createOauthService(
  repository: OauthRepository,
  options: { secret: string; issuer: string; now?: () => Date },
) {
  const now = options.now ?? (() => new Date());

  function issueTokens(input: {
    user: DirectoryUser;
    account: OauthAccount;
    session: PortalSessionRecord;
    scope: string;
    nonce: string | null;
  }): TokenResult {
    const claims: AccessClaims = {
      sub: input.user.id,
      email: input.user.email,
      name: input.user.name,
      accountId: input.account.id,
      sessionId: input.session.id,
      authenticator: input.session.authenticator,
      scope: input.scope,
      clientId: input.account.clientId,
      nonce: input.nonce,
    };
    const refreshToken = `mur_${randomBytes(32).toString("base64url")}`;
    const issuedAt = now();
    const accessTtlSeconds = Math.max(1, Math.floor((input.session.expiresAt.getTime() - issuedAt.getTime()) / 1000));
    return {
      access_token: signJwt(claims, {
        secret: options.secret,
        issuer: options.issuer,
        ttlSeconds: accessTtlSeconds,
        typ: "access",
        now: issuedAt,
      }),
      id_token: signJwt(claims, {
        secret: options.secret,
        issuer: options.issuer,
        ttlSeconds: ID_TTL_SECONDS,
        typ: "id",
        now: issuedAt,
      }),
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

  return {
    async authorize(
      request: AuthorizeRequest,
      user: DirectoryUser,
      authenticator: string,
      meta: { ipAddress?: string | null; userAgent?: string | null } = {},
    ): Promise<{ ok: true; redirectTo: string; sessionId: string } | OauthFailure> {
      const account = await repository.findAccountByClientId(request.clientId);
      if (!account || account.clientId !== request.clientId) {
        return fail("invalid_client", "Unknown client", 401);
      }
      if (!callbackAllowed(account.callbacks, account.domains, request.redirectUri)) {
        return fail("invalid_request", "redirect_uri is not registered for this account");
      }
      if (!isAuthenticator(authenticator)) {
        return fail("invalid_request", "Unknown sign-in method");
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
      });
      if (session.accountId !== account.id || session.userId !== user.id || session.authenticator !== authenticator) {
        return fail("server_error", "Session was not stored for this account", 500);
      }
      const code = `mucode_${randomBytes(32).toString("base64url")}`;
      const redirectUri = normalizeCallback(request.redirectUri);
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
        redirectTo: authorizationRedirect(redirectUri, { code, state: request.state }),
      };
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
      const token = issueTokens({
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
      if (current.revokedAt) {
        await repository.revokeRefreshFamily(account.id, current.familyId);
        await repository.revokeSession(current.sessionId, account.id);
        return fail("invalid_grant", "Refresh token has already been used");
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
      const token = issueTokens({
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

    async userInfo(accessToken: string): Promise<
      | {
          ok: true;
          profile: {
            sub: string;
            email: string;
            name: string;
            account_id: string;
            authenticator: string;
          };
        }
      | OauthFailure
    > {
      const claims = verifyJwt(accessToken, options.secret, {
        issuer: options.issuer,
        typ: "access",
        now: now(),
        ignoreExpiration: true,
      });
      if (!claims) {
        return fail("invalid_token", "Access token is invalid", 401);
      }
      const session = await repository.findSession(claims.sessionId, claims.accountId);
      if (!sessionIsActive(session, claims.accountId, claims.sub, claims.authenticator)) {
        return fail("invalid_token", "Session is no longer active", 401);
      }
      return {
        ok: true,
        profile: {
          sub: claims.sub,
          email: claims.email,
          name: claims.name,
          account_id: claims.accountId,
          authenticator: claims.authenticator,
        },
      };
    },

    async revoke(token: string, clientId: string, clientSecret: string | null): Promise<OauthFailure | { ok: true }> {
      const account = await repository.findAccountByClientId(clientId);
      if (!account || !secretMatches(account, clientSecret)) {
        return fail("invalid_client", "Client authentication failed", 401);
      }
      const refresh = await repository.findRefresh(sha256(token));
      if (refresh && refresh.accountId === account.id) {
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
