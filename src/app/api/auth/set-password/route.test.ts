import { GET, POST } from "@/app/api/auth/set-password/route";
import { SET_PASSWORD_CONTRACT } from "@/server/auth/password-check";
import { getAuth } from "@/server/auth/auth";
import { setPasswordForUser } from "@/server/auth/password-check-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/password-check-runtime", () => ({ setPasswordForUser: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_1" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/set-password", () => {
  it("returns the set-password contract", async () => {
    const response = await GET(jsonRequest("/api/auth/set-password", "GET"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(SET_PASSWORD_CONTRACT);
  });

  it("requires a signed-in person", async () => {
    getSession.mockResolvedValue(null);
    expect((await GET(jsonRequest("/api/auth/set-password", "GET"))).status).toBe(401);
    expect((await POST(jsonRequest("/api/auth/set-password", "POST", { password: "new-child-password" }))).status).toBe(
      401,
    );
  });

  it("accepts an OAuth access token", async () => {
    getSession.mockResolvedValue(null);
    userInfo.mockResolvedValue({ ok: true, profile: { sub: "user_1" } });
    const response = await GET(
      jsonRequest("/api/auth/set-password", "GET", undefined, { authorization: "Bearer access-token" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(SET_PASSWORD_CONTRACT);
    expect(userInfo).toHaveBeenCalledWith("access-token");
  });

  it("sets a child password for the signed-in parent", async () => {
    jest.mocked(setPasswordForUser).mockResolvedValue({ status: true, userId: "user_child" });
    const body = { password: "new-child-password", username: "kid.one" };
    const response = await POST(jsonRequest("/api/auth/set-password", "POST", body));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: true, userId: "user_child" });
    expect(setPasswordForUser).toHaveBeenCalledWith("user_1", body);
  });
});
