jest.mock("@/server/privacy/task-runtime", () => ({ runPrivacyTasksSoon: jest.fn() }));

import { POST as revoke } from "@/app/oauth/revoke/route";
import { POST as token } from "@/app/oauth/token/route";
import { GET as userinfo } from "@/app/oauth/userinfo/route";
import { getOauthService } from "@/server/oauth/runtime";
import { formRequest, jsonRequest } from "@/test/requests";

jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const service = {
  exchangeAuthorizationCode: jest.fn(),
  refresh: jest.fn(),
  revoke: jest.fn(),
  userInfo: jest.fn(),
};

const issued = { access_token: "at", token_type: "Bearer", expires_in: 2592000, refresh_token: "mur_1", id_token: "it", scope: "openid" };

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getOauthService).mockReturnValue(service as unknown as ReturnType<typeof getOauthService>);
});

describe("POST /oauth/token", () => {
  it("answers 503 when sign-in is not configured", async () => {
    jest.mocked(getOauthService).mockReturnValue(null);
    const response = await token(formRequest("/oauth/token", {}));
    expect(response.status).toBe(503);
  });

  it("rejects a request without a client id as invalid_client with 401", async () => {
    const response = await token(formRequest("/oauth/token", { grant_type: "authorization_code" }));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: "invalid_client" });
  });

  it("rejects an unknown grant with 400", async () => {
    const response = await token(formRequest("/oauth/token", { grant_type: "password", client_id: "muc_a" }));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "invalid_request" });
  });

  it("exchanges an authorization code", async () => {
    service.exchangeAuthorizationCode.mockResolvedValue({ ok: true, token: issued });
    const response = await token(
      formRequest("/oauth/token", {
        grant_type: "authorization_code",
        client_id: "muc_a",
        code: "mucode_1",
        redirect_uri: "https://app.example.org/callback",
        code_verifier: "v".repeat(43),
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(issued);
    expect(service.exchangeAuthorizationCode).toHaveBeenCalledWith(
      expect.objectContaining({ code: "mucode_1", clientId: "muc_a", clientSecret: null }),
    );
  });

  it("refreshes with client credentials from HTTP Basic", async () => {
    service.refresh.mockResolvedValue({ ok: true, token: issued });
    const basic = Buffer.from("muc_a:mus_secret").toString("base64");
    await token(formRequest("/oauth/token", { grant_type: "refresh_token", refresh_token: "mur_1" }, { authorization: `Basic ${basic}` }));
    expect(service.refresh).toHaveBeenCalledWith(
      expect.objectContaining({ refreshToken: "mur_1", clientId: "muc_a", clientSecret: "mus_secret" }),
    );
  });

  it("passes through a service failure", async () => {
    service.refresh.mockResolvedValue({ ok: false, error: "invalid_grant", description: "Refresh token was reused", status: 400 });
    const response = await token(formRequest("/oauth/token", { grant_type: "refresh_token", refresh_token: "mur_1", client_id: "muc_a" }));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_grant", error_description: "Refresh token was reused" });
  });
});

describe("POST /oauth/revoke", () => {
  it("requires a token and client id", async () => {
    const response = await revoke(formRequest("/oauth/revoke", { token: "t" }));
    expect(response.status).toBe(400);
    expect(service.revoke).not.toHaveBeenCalled();
  });

  it("returns an empty 200 on success", async () => {
    service.revoke.mockResolvedValue({ ok: true });
    const response = await revoke(formRequest("/oauth/revoke", { token: "t", client_id: "muc_a", client_secret: "s" }));
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("");
    expect(service.revoke).toHaveBeenCalledWith("t", "muc_a", "s");
  });

  it("reports a bad client", async () => {
    service.revoke.mockResolvedValue({ ok: false, error: "invalid_client", description: "Unknown client", status: 401 });
    const response = await revoke(formRequest("/oauth/revoke", { token: "t", client_id: "muc_a" }));
    expect(response.status).toBe(401);
  });
});

describe("GET /oauth/userinfo", () => {
  it("requires a bearer token", async () => {
    const response = await userinfo(jsonRequest("/oauth/userinfo", "GET"));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: "invalid_token" });
  });

  it("returns the profile for a valid token", async () => {
    const profile = { sub: "u1", email: "a@example.org", name: "A", account_id: "t1", authenticator: "otp" };
    service.userInfo.mockResolvedValue({ ok: true, profile });
    const response = await userinfo(jsonRequest("/oauth/userinfo", "GET", undefined, { authorization: "Bearer at" }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(profile);
    expect(service.userInfo).toHaveBeenCalledWith("at", { profileOnly: true });
  });

  it("rejects a revoked token", async () => {
    service.userInfo.mockResolvedValue({ ok: false, error: "invalid_token", description: "Session revoked", status: 401 });
    const response = await userinfo(jsonRequest("/oauth/userinfo", "GET", undefined, { authorization: "Bearer at" }));
    expect(response.status).toBe(401);
  });
});
