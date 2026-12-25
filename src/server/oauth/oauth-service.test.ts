import { createHash, randomBytes } from "node:crypto";
import { createOauthService, type OauthAccount, type OauthRepository, type PortalSessionRecord, type StoredCode, type StoredRefresh } from "@/server/oauth/oauth-service";
import { signJwt, verifyJwt } from "@/server/oauth/jwt";
import { sha256 } from "@/server/oauth/hash";

const SECRET = "test-secret-that-is-long-enough";
const ISSUER = "http://localhost:3000";

function challengeFor(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

function account(overrides: Partial<OauthAccount> = {}): OauthAccount {
  return {
    id: "tenant_clockedin",
    clientId: "muc_clockedinclientid1",
    clientSecretHash: null,
    title: "Clocked In",
    domains: ["example.org"],
    callbacks: ["https://app.example.org/callback"],
    allowlist: [],
    ...overrides,
  };
}

function memoryOauth(accounts: OauthAccount[]) {
  const sessions: PortalSessionRecord[] = [];
  const codes: Array<StoredCode & { codeHash: string; consumed: boolean }> = [];
  const refreshes: Array<StoredRefresh & { tokenHash: string }> = [];
  const repository: OauthRepository = {
    async findAccountByClientId(clientId) {
      return accounts.find((item) => item.clientId === clientId) ?? null;
    },
    async createSession(input) {
      const session = {
        id: `ps_${randomBytes(4).toString("hex")}`,
        accountId: input.accountId,
        userId: input.userId,
        authenticator: input.authenticator,
        expiresAt: input.expiresAt,
        revokedAt: null,
      };
      sessions.push(session);
      return session;
    },
    async findSession(sessionId, accountId) {
      return sessions.find((item) => item.id === sessionId && item.accountId === accountId) ?? null;
    },
    async revokeSession(sessionId) {
      const session = sessions.find((item) => item.id === sessionId);
      if (session) {
        session.revokedAt = new Date();
      }
    },
    async saveCode(input) {
      codes.push({ ...input, consumed: false });
    },
    async consumeCode(codeHash, now) {
      const code = codes.find((item) => item.codeHash === codeHash && !item.consumed && item.expiresAt > now);
      if (!code) {
        return null;
      }
      code.consumed = true;
      return code;
    },
    async saveRefresh(input) {
      refreshes.push(input);
    },
    async findRefresh(tokenHash) {
      return refreshes.find((item) => item.tokenHash === tokenHash) ?? null;
    },
    async revokeRefreshFamily(accountId, familyId) {
      for (const token of refreshes) {
        if (token.accountId === accountId && token.familyId === familyId) {
          token.revokedAt = new Date();
        }
      }
    },
    async findUser(userId) {
      return { id: userId, email: "ada@example.org", name: "Ada" };
    },
  };
  return { repository, sessions, codes };
}

const user = { id: "user_ada12345", email: "ada@example.org", name: "Ada" };

describe("oauth service", () => {
  it("keeps a separate session for each account and rejects a reused code", async () => {
    const clocked = account();
    const grants = account({
      id: "tenant_grantsapp",
      clientId: "muc_grantsappclientid1",
      title: "Grants",
      callbacks: ["https://grants.example.org/callback"],
    });
    const { repository, sessions } = memoryOauth([clocked, grants]);
    const service = createOauthService(repository, { secret: SECRET, issuer: ISSUER });
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const request = {
      responseType: "code" as const,
      redirectUri: "https://app.example.org/callback",
      codeChallenge: challengeFor(verifier),
      codeChallengeMethod: "S256" as const,
      state: "state-clocked",
      scope: "openid profile email",
      nonce: null,
      clientId: clocked.clientId,
    };
    const first = await service.authorize(request, user, "email-password");
    const second = await service.authorize(
      { ...request, clientId: grants.clientId, redirectUri: "https://grants.example.org/callback", state: "state-grants" },
      user,
      "google",
    );
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) {
      return;
    }
    expect(sessions).toHaveLength(2);
    expect(sessions.map((session) => session.accountId).sort()).toEqual(["tenant_clockedin", "tenant_grantsapp"]);
    expect(sessions.map((session) => session.authenticator).sort()).toEqual(["email-password", "google"]);
    expect(new Set(sessions.map((session) => session.id)).size).toBe(2);

    const code = new URL(first.redirectTo).searchParams.get("code") ?? "";
    const exchanged = await service.exchangeAuthorizationCode({
      code,
      redirectUri: request.redirectUri,
      clientId: clocked.clientId,
      clientSecret: null,
      codeVerifier: verifier,
    });
    expect(exchanged.ok).toBe(true);
    const replay = await service.exchangeAuthorizationCode({
      code,
      redirectUri: request.redirectUri,
      clientId: clocked.clientId,
      clientSecret: null,
      codeVerifier: verifier,
    });
    expect(replay.ok).toBe(false);
    if (exchanged.ok) {
      const claims = verifyJwt(exchanged.token.access_token, SECRET, { issuer: ISSUER, typ: "access" });
      expect(claims?.accountId).toBe("tenant_clockedin");
      expect(claims?.authenticator).toBe("email-password");
      const info = await service.userInfo(exchanged.token.access_token);
      expect(info.ok && info.ok && info.profile.account_id).toBe("tenant_clockedin");
    }
  });

  it("rejects an email outside the allowlist and accepts any known sign-in method", async () => {
    const { repository } = memoryOauth([account({ allowlist: ["member@example.org"] })]);
    const service = createOauthService(repository, { secret: SECRET, issuer: ISSUER });
    const request = {
      responseType: "code" as const,
      clientId: "muc_clockedinclientid1",
      redirectUri: "https://app.example.org/callback",
      codeChallenge: challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
      codeChallengeMethod: "S256" as const,
      state: "state-1",
      scope: "openid",
      nonce: null,
    };
    const denied = await service.authorize(request, user, "otp");
    expect(denied.ok).toBe(false);
    const allowed = await service.authorize(request, { ...user, email: "member@example.org" }, "email-password");
    expect(allowed.ok).toBe(true);
    const unknown = await service.authorize(request, { ...user, email: "member@example.org" }, "sms");
    expect(unknown.ok).toBe(false);
  });

  it("rotates refresh tokens and revokes the family when a used token is presented again", async () => {
    const { repository } = memoryOauth([account()]);
    const service = createOauthService(repository, { secret: SECRET, issuer: ISSUER });
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const authorized = await service.authorize(
      {
        responseType: "code",
        clientId: "muc_clockedinclientid1",
        redirectUri: "https://app.example.org/callback",
        codeChallenge: challengeFor(verifier),
        codeChallengeMethod: "S256",
        state: "state-1",
        scope: "openid email",
        nonce: "nonce-1",
      },
      user,
      "email-password",
    );
    if (!authorized.ok) {
      throw new Error(authorized.description);
    }
    const code = new URL(authorized.redirectTo).searchParams.get("code") ?? "";
    const exchanged = await service.exchangeAuthorizationCode({
      code,
      redirectUri: "https://app.example.org/callback",
      clientId: "muc_clockedinclientid1",
      clientSecret: null,
      codeVerifier: verifier,
    });
    if (!exchanged.ok) {
      throw new Error(exchanged.description);
    }
    const rotated = await service.refresh({
      refreshToken: exchanged.token.refresh_token,
      clientId: "muc_clockedinclientid1",
      clientSecret: null,
    });
    expect(rotated.ok).toBe(true);
    const reused = await service.refresh({
      refreshToken: exchanged.token.refresh_token,
      clientId: "muc_clockedinclientid1",
      clientSecret: null,
    });
    expect(reused.ok).toBe(false);
    if (rotated.ok) {
      const afterReuse = await service.refresh({
        refreshToken: rotated.token.refresh_token,
        clientId: "muc_clockedinclientid1",
        clientSecret: null,
      });
      expect(afterReuse.ok).toBe(false);
      expect(sha256(exchanged.token.refresh_token)).not.toBe(sha256(rotated.token.refresh_token));
    }
  });

  it("keeps an access token valid while the application session is active", async () => {
    const { repository, sessions } = memoryOauth([account()]);
    let current = new Date("2026-12-25T19:00:00.000Z");
    const service = createOauthService(repository, { secret: SECRET, issuer: ISSUER, now: () => current });
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const authorized = await service.authorize(
      {
        responseType: "code",
        clientId: "muc_clockedinclientid1",
        redirectUri: "https://app.example.org/callback",
        codeChallenge: challengeFor(verifier),
        codeChallengeMethod: "S256",
        state: "state-1",
        scope: "openid email",
        nonce: null,
      },
      user,
      "email-password",
    );
    if (!authorized.ok) {
      throw new Error(authorized.description);
    }
    const code = new URL(authorized.redirectTo).searchParams.get("code") ?? "";
    const exchanged = await service.exchangeAuthorizationCode({
      code,
      redirectUri: "https://app.example.org/callback",
      clientId: "muc_clockedinclientid1",
      clientSecret: null,
      codeVerifier: verifier,
    });
    if (!exchanged.ok) {
      throw new Error(exchanged.description);
    }
    expect(exchanged.token.expires_in).toBeGreaterThan(29 * 24 * 60 * 60);
    const accessClaims = verifyJwt(exchanged.token.access_token, SECRET, { issuer: ISSUER, typ: "access", now: current });
    const idClaims = verifyJwt(exchanged.token.id_token, SECRET, { issuer: ISSUER, typ: "id", now: current });
    expect(accessClaims?.exp).toBe(Math.floor(sessions[0]!.expiresAt.getTime() / 1000));
    expect(idClaims?.exp).toBe(Math.floor(current.getTime() / 1000) + 15 * 60);

    current = new Date("2026-12-25T19:16:00.000Z");
    expect(verifyJwt(exchanged.token.access_token, SECRET, { issuer: ISSUER, typ: "access", now: current })?.sub).toBe(
      user.id,
    );
    const stillActive = await service.userInfo(exchanged.token.access_token);
    expect(stillActive.ok && stillActive.profile.sub).toBe(user.id);

    const expiredAccess = signJwt(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        accountId: "tenant_clockedin",
        sessionId: sessions[0]!.id,
        authenticator: "email-password",
        scope: "openid email",
        clientId: "muc_clockedinclientid1",
      },
      { secret: SECRET, issuer: ISSUER, ttlSeconds: 60, typ: "access", now: new Date("2026-12-25T19:00:00.000Z") },
    );
    expect(verifyJwt(expiredAccess, SECRET, { issuer: ISSUER, typ: "access", now: current })).toBeNull();
    const previouslyIssued = await service.userInfo(expiredAccess);
    expect(previouslyIssued.ok && previouslyIssued.profile.sub).toBe(user.id);

    sessions[0]!.revokedAt = current;
    const revoked = await service.userInfo(exchanged.token.access_token);
    expect(revoked.ok).toBe(false);
  });

  it("rejects a verifier that does not match and a redirect registered for another account", async () => {
    const { repository } = memoryOauth([account()]);
    const service = createOauthService(repository, { secret: SECRET, issuer: ISSUER });
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const wrong = await service.authorize(
      {
        responseType: "code",
        clientId: "muc_clockedinclientid1",
        redirectUri: "https://evil.example.net/callback",
        codeChallenge: challengeFor(verifier),
        codeChallengeMethod: "S256",
        state: "state-1",
        scope: "openid",
        nonce: null,
      },
      user,
      "google",
    );
    expect(wrong.ok).toBe(false);
    const authorized = await service.authorize(
      {
        responseType: "code",
        clientId: "muc_clockedinclientid1",
        redirectUri: "https://app.example.org/callback",
        codeChallenge: challengeFor(verifier),
        codeChallengeMethod: "S256",
        state: "state-1",
        scope: "openid",
        nonce: null,
      },
      user,
      "google",
    );
    if (!authorized.ok) {
      throw new Error(authorized.description);
    }
    const code = new URL(authorized.redirectTo).searchParams.get("code") ?? "";
    const mismatch = await service.exchangeAuthorizationCode({
      code,
      redirectUri: "https://app.example.org/callback",
      clientId: "muc_clockedinclientid1",
      clientSecret: null,
      codeVerifier: "another-verifier-that-is-long-enough-for-pkce-use",
    });
    expect(mismatch.ok).toBe(false);
  });
});
