import { createHash, randomBytes } from "node:crypto";
import { createOauthService, type OauthAccount, type OauthRepository, type PortalSessionRecord, type StoredCode, type StoredRefresh } from "@/server/oauth/oauth-service";
import { verifyJwt } from "@/server/oauth/jwt";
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
    providers: ["email-password", "google"],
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
  const members: Array<{ accountId: string; userId: string; role: string }> = [];
  const repository: OauthRepository = {
    async findAccountByClientId(clientId) {
      return accounts.find((item) => item.clientId === clientId) ?? null;
    },
    async findMembership(accountId, userId) {
      return members.find((item) => item.accountId === accountId && item.userId === userId) ?? null;
    },
    async addMembership(accountId, userId) {
      members.push({ accountId, userId, role: "member" });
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
  return { repository, sessions, members, codes };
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

  it("rejects an email outside the allowlist and a disabled provider", async () => {
    const { repository } = memoryOauth([
      account({ allowlist: ["member@example.org"], providers: ["magic-link"] }),
    ]);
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
    const denied = await service.authorize(request, user, "magic-link");
    expect(denied.ok).toBe(false);
    const provider = await service.authorize(request, { ...user, email: "member@example.org" }, "email-password");
    expect(provider.ok).toBe(false);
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
