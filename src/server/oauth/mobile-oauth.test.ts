import { createHash } from "node:crypto";
import { mobileCallbackAllowed, normalizeMobileCallback } from "@/server/accounts/account-policy";
import { sha256 } from "@/server/oauth/hash";
import { generateSigningKey, verifyRs256Hint } from "@/server/oauth/jwt";
import { validateAuthorizeRequest, type AuthorizeRequest } from "@/server/oauth/oauth-rules";
import {
  createOauthService,
  reauthenticationNeeded,
  type OauthAccount,
  type OauthRepository,
  type PortalSessionRecord,
  type StoredCode,
  type StoredRefresh,
} from "@/server/oauth/oauth-service";
import { createReauthMarker, reauthSatisfied, withReauthMarker } from "@/server/oauth/reauth";
import { seal, unseal } from "@/server/oauth/seal";

const SECRET = "test-secret-that-is-long-enough";
const ISSUER = "https://auth.example.org";
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CALLBACK = "org.example.app:/callback";
const DAY = 86_400_000;
const key = generateSigningKey();
const user = { id: "user_ada12345", email: "ada@example.org", name: "Ada", emailVerified: true, childAccount: false };

const web: OauthAccount = {
  id: "tenant_one",
  clientId: "muc_webclientid000001",
  clientSecretHash: sha256("web-secret"),
  title: "App",
  domains: ["example.org"],
  callbacks: ["https://app.example.org/callback"],
  allowlist: [],
};

const request: AuthorizeRequest = {
  responseType: "code",
  clientId: "muc_mobileclientid0001",
  redirectUri: CALLBACK,
  codeChallenge: createHash("sha256").update(VERIFIER).digest("base64url"),
  codeChallengeMethod: "S256",
  state: "st",
  scope: "openid email",
  nonce: "n1",
};

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());

function setup(overrides: Partial<OauthAccount> = {}) {
  let clock = Date.now();
  const mobile: OauthAccount = { ...web, clientId: request.clientId, clientSecretHash: null, callbacks: [CALLBACK], mobile: true, ...overrides };
  const sessions: PortalSessionRecord[] = [];
  const codes = new Map<string, StoredCode>();
  const refreshes = new Map<string, StoredRefresh>();
  const repository: OauthRepository = {
    findAccountByClientId: async (id) => [web, mobile].find((item) => item.clientId === id) ?? null,
    async createSession(input) {
      const session = { ...input, id: `ps_${sessions.length}`, createdAt: new Date(clock), revokedAt: null };
      sessions.push(session);
      return session;
    },
    findSession: async (id) => sessions.find((item) => item.id === id) ?? null,
    async revokeSession(id) {
      for (const item of sessions) if (item.id === id) item.revokedAt = new Date(clock);
    },
    async saveCode(input) {
      codes.set(input.codeHash, input);
    },
    async consumeCode(hash) {
      const code = codes.get(hash) ?? null;
      codes.delete(hash);
      return code;
    },
    async saveRefresh(input) {
      refreshes.set(input.tokenHash, input);
    },
    async findRefresh(hash) {
      const found = refreshes.get(hash);
      return found ? { ...found } : null;
    },
    async revokeRefreshFamily(_, familyId) {
      for (const item of refreshes.values()) if (item.familyId === familyId) item.revokedAt = new Date(clock);
    },
    async rotateRefresh({ tokenHash, now, next }) {
      const current = refreshes.get(tokenHash);
      if (!current || current.revokedAt) return false;
      Object.assign(current, { revokedAt: now, rotatedAt: now });
      refreshes.set(next.tokenHash, { ...next });
      sessions.find((item) => item.id === next.sessionId)!.expiresAt = next.expiresAt;
      return true;
    },
    findUser: async () => user,
  };
  const service = createOauthService(repository, { secret: SECRET, issuer: ISSUER, now: () => new Date(clock), signingKey: async () => key });
  async function code(scope = request.scope) {
    const result = await service.authorize({ ...request, scope }, user, "passkey", { amr: ["pop", "mfa"], authTime: new Date(clock) });
    if (!result.ok) throw new Error(result.description);
    return new URL(result.redirectTo).searchParams;
  }
  const exchange = (value: string | null, clientId = mobile.clientId, clientSecret: string | null = null) =>
    service.exchangeAuthorizationCode({ code: value ?? "", redirectUri: CALLBACK, clientId, clientSecret, codeVerifier: VERIFIER });
  async function tokens(scope?: string) {
    const result = await exchange((await code(scope)).get("code"));
    if (!result.ok) throw new Error(result.description);
    return result.token;
  }
  const refresh = (refreshToken: string) => service.refresh({ refreshToken, clientId: mobile.clientId, clientSecret: null });
  return { service, mobile, sessions, code, exchange, tokens, refresh, advance: (ms: number) => (clock += ms) };
}

describe("mobile callbacks", () => {
  it("accepts https and reverse-domain schemes", () => {
    expect(normalizeMobileCallback(CALLBACK)).toBe(CALLBACK);
    expect(mobileCallbackAllowed(["https://app.example.org/cb"], ["example.org"], "https://app.example.org/cb")).toBe(true);
    expect(mobileCallbackAllowed(["https://evil.test/cb"], ["example.org"], "https://evil.test/cb")).toBe(false);
    expect(mobileCallbackAllowed([CALLBACK], [], "org.example.app:/other")).toBe(false);
  });

  it.each(["http://app.example.org/cb", "javascript:alert(1)", "data:text/html,x", "myapp:/cb", `${CALLBACK}#x`, "org.example.app:cb", "nope", "https://u:p@example.org/"])(
    "rejects %s",
    (value) => {
      expect(() => normalizeMobileCallback(value)).toThrow();
      expect(mobileCallbackAllowed([value], ["example.org"], value)).toBe(false);
    },
  );
});

describe("mobile oauth", () => {
  it("issues RS256 ID tokens with only the granted claims", async () => {
    const { service, code, tokens } = setup();
    expect((await code()).get("iss")).toBe(ISSUER);
    const token = await tokens();
    const [header, body] = token.id_token.split(".").map((part, index) => (index < 2 ? decode(part) : null));
    expect(header).toMatchObject({ alg: "RS256", kid: key.kid });
    expect(body).toMatchObject({ aud: request.clientId, email: user.email, email_verified: true, child_account: false, amr: ["pop", "mfa"], nonce: "n1" });
    expect(body.name).toBeUndefined();
    expect(token.expires_in).toBe(900);
    const info = await service.userInfo(token.access_token, { profileOnly: true });
    expect(info).toMatchObject({ ok: true, profile: { account_id: "tenant_one", email: user.email, child_account: false } });
    expect(info.ok && info.profile.name).toBeUndefined();
  });

  it("keeps web and mobile tokens of one application apart", async () => {
    const { service, code, exchange, tokens } = setup();
    expect(await exchange((await code()).get("code"), web.clientId, "web-secret")).toMatchObject({ ok: false, error: "invalid_grant" });
    const token = await tokens();
    expect(await service.refresh({ refreshToken: token.refresh_token, clientId: web.clientId, clientSecret: "web-secret" })).toMatchObject({ ok: false });
  });

  it("expires access tokens and guards credential APIs", async () => {
    const { service, mobile, tokens, advance } = setup({ accountScope: true });
    const plain = await tokens();
    expect(await service.userInfo(plain.access_token)).toMatchObject({ ok: false, error: "insufficient_scope" });
    const scoped = await tokens("openid account");
    expect(await service.userInfo(scoped.access_token)).toMatchObject({ ok: true });
    mobile.accountScope = false;
    expect(await service.userInfo(scoped.access_token)).toMatchObject({ ok: false });
    expect(await service.authorize({ ...request, scope: "openid account" }, user, "passkey")).toMatchObject({ error: "invalid_scope" });
    advance(901_000);
    expect(await service.userInfo(plain.access_token, { profileOnly: true })).toMatchObject({ ok: false, error: "invalid_token" });
  });

  it("gives racing refreshes the same successor and revokes on later reuse", async () => {
    const { tokens, refresh, advance, sessions } = setup();
    const first = await tokens();
    const [a, b] = await Promise.all([refresh(first.refresh_token), refresh(first.refresh_token)]);
    if (!a.ok || !b.ok) throw new Error("refresh failed");
    expect(a.token.refresh_token).toBe(b.token.refresh_token);
    advance(31_000);
    expect(await refresh(first.refresh_token)).toMatchObject({ ok: false });
    expect(sessions[0]!.revokedAt).not.toBeNull();
    expect(await refresh(a.token.refresh_token)).toMatchObject({ ok: false });
  });

  it("extends sessions on use up to 90 days", async () => {
    const { tokens, refresh, advance, sessions } = setup();
    let token = (await tokens()).refresh_token;
    const start = sessions[0]!.createdAt!.getTime();
    for (let i = 0; i < 3; i += 1) {
      advance(25 * DAY);
      const result = await refresh(token);
      if (!result.ok) throw new Error(result.description);
      token = result.token.refresh_token;
    }
    expect(sessions[0]!.expiresAt.getTime()).toBe(start + 90 * DAY);
  });

  it("enforces social, strength, and freshness rules", async () => {
    const { service } = setup({ hideSocialLogin: true });
    expect(await service.authorize(request, user, "google")).toMatchObject({ error: "login_required" });
    expect(await service.authorize({ ...request, requireMfa: true }, user, "otp", { amr: ["otp"] })).toMatchObject({ error: "login_required" });
    expect(await service.authorize({ ...request, prompt: "login" }, user, "otp")).toMatchObject({ error: "login_required" });
    const now = new Date();
    const authTime = new Date(now.getTime() - 60_000);
    expect(reauthenticationNeeded({ prompt: "login" }, { authTime }, now, "start")).toBe("login");
    expect(reauthenticationNeeded({ prompt: "login" }, { authTime }, now, "approve")).toBeNull();
    expect(reauthenticationNeeded({ maxAge: 120 }, { authTime }, now, "start")).toBeNull();
  });

  it("only redirects errors and logouts to registered callbacks", async () => {
    const { service, tokens } = setup();
    expect(await service.errorRedirect(request, "access_denied", "Cancelled")).toContain("error=access_denied");
    expect(await service.errorRedirect({ ...request, redirectUri: "org.evil.app:/cb" }, "access_denied", "x")).toBeNull();
    const { id_token } = await tokens();
    const logout = { clientId: null, idTokenHint: id_token, redirectUri: CALLBACK, state: "s" };
    expect(await service.logoutRedirect(logout)).toBe(`${CALLBACK}?state=s`);
    expect(await service.logoutRedirect({ ...logout, clientId: web.clientId })).toBeNull();
    expect(await service.logoutRedirect({ ...logout, redirectUri: "org.evil.app:/cb" })).toBeNull();
    expect(await service.logoutRedirect({ ...logout, idTokenHint: null })).toBeNull();
    expect(verifyRs256Hint(id_token, [key.publicJwk], "https://other")).toBeNull();
    expect(verifyRs256Hint("a.b.c", [key.publicJwk], ISSUER)).toBeNull();
    expect(verifyRs256Hint("a", [], ISSUER)).toBeNull();
  });
});

describe("authorize helpers", () => {
  it("parses the extra parameters", () => {
    expect(validateAuthorizeRequest({ ...request, prompt: "login", maxAge: "60", loginHint: "a@b.c", acrValues: "mfa", platform: "iOS" })).toMatchObject({
      value: { prompt: "login", maxAge: 60, loginHint: "a@b.c", requireMfa: true, iosPlatform: true },
    });
    expect(validateAuthorizeRequest({ ...request, maxAge: null, prompt: "create" })).toMatchObject({ value: { prompt: "create" } });
    expect(validateAuthorizeRequest({ ...request, maxAge: "soon" }).ok).toBe(false);
    expect(validateAuthorizeRequest({ ...request, maxAge: null, loginHint: "a".repeat(400) }).ok).toBe(false);
  });

  it("accepts a reauth marker only for a later sign-in on the same request", () => {
    const marker = createReauthMarker("st", SECRET, 1000);
    expect(reauthSatisfied(marker, "st", new Date(2000), SECRET, 3000)).toBe(true);
    expect(reauthSatisfied(marker, "st", new Date(500), SECRET, 3000)).toBe(false);
    expect(reauthSatisfied(marker, "other", new Date(2000), SECRET, 3000)).toBe(false);
    expect(reauthSatisfied(null, "st", null, SECRET)).toBe(false);
    expect(withReauthMarker("/x?a=1", "st", SECRET)).toContain("&reauth=");
  });

  it("seals secrets", () => {
    const sealed = seal("value", SECRET);
    expect(sealed).not.toContain("value");
    expect(unseal(sealed, SECRET)).toBe("value");
    expect(() => unseal(sealed, "another-secret")).toThrow();
  });
});
