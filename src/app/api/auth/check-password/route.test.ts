import { GET, POST } from "@/app/api/auth/check-password/route";
import { CHECK_PASSWORD_CONTRACT } from "@/server/auth/password-check";
import { getAuth } from "@/server/auth/auth";
import { checkPasswordForUser } from "@/server/auth/password-check-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/password-check-runtime", () => ({ checkPasswordForUser: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_1" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/check-password", () => {
  it("returns the password-check contract", async () => {
    const response = await GET(jsonRequest("/api/auth/check-password", "GET"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(CHECK_PASSWORD_CONTRACT);
  });

  it("requires a signed-in person", async () => {
    getSession.mockResolvedValue(null);
    expect((await GET(jsonRequest("/api/auth/check-password", "GET"))).status).toBe(401);
    expect((await POST(jsonRequest("/api/auth/check-password", "POST", { password: "correct-horse-battery" }))).status).toBe(
      401,
    );
  });

  it("accepts an OAuth access token", async () => {
    getSession.mockResolvedValue(null);
    userInfo.mockResolvedValue({ ok: true, profile: { sub: "user_1" } });
    const response = await GET(
      jsonRequest("/api/auth/check-password", "GET", undefined, { authorization: "Bearer access-token" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(CHECK_PASSWORD_CONTRACT);
    expect(userInfo).toHaveBeenCalledWith("access-token");
  });

  it("checks the signed-in person's password", async () => {
    jest.mocked(checkPasswordForUser).mockResolvedValue({ status: true });
    const response = await POST(jsonRequest("/api/auth/check-password", "POST", { password: "correct-horse-battery" }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: true });
    expect(checkPasswordForUser).toHaveBeenCalledWith("user_1", "correct-horse-battery", {
      password: "correct-horse-battery",
    });
  });
});
