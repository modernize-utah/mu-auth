import { GET, POST } from "@/app/api/auth/update-username/route";
import { UPDATE_USERNAME_CONTRACT } from "@/server/auth/username-update";
import { getAuth } from "@/server/auth/auth";
import { updateUsernameForUser } from "@/server/auth/username-update-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/username-update-runtime", () => ({ updateUsernameForUser: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_child" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/update-username", () => {
  it("returns the update-username contract", async () => {
    const response = await GET(jsonRequest("/api/auth/update-username", "GET"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(UPDATE_USERNAME_CONTRACT);
  });

  it("requires a signed-in person", async () => {
    getSession.mockResolvedValue(null);
    expect((await GET(jsonRequest("/api/auth/update-username", "GET"))).status).toBe(401);
    expect((await POST(jsonRequest("/api/auth/update-username", "POST", { username: "kid.two" }))).status).toBe(401);
  });

  it("accepts an OAuth access token", async () => {
    getSession.mockResolvedValue(null);
    userInfo.mockResolvedValue({ ok: true, profile: { sub: "user_child" } });
    const response = await GET(
      jsonRequest("/api/auth/update-username", "GET", undefined, { authorization: "Bearer access-token" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(UPDATE_USERNAME_CONTRACT);
    expect(userInfo).toHaveBeenCalledWith("access-token");
  });

  it("updates the signed-in child username", async () => {
    jest.mocked(updateUsernameForUser).mockResolvedValue({
      status: true,
      userId: "user_child",
      username: "kid.two",
      email: "kid.two@child.accounts.invalid",
    });
    const body = { username: "kid.two" };
    const response = await POST(jsonRequest("/api/auth/update-username", "POST", body));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: true,
      userId: "user_child",
      username: "kid.two",
      email: "kid.two@child.accounts.invalid",
    });
    expect(updateUsernameForUser).toHaveBeenCalledWith("user_child", body);
  });
});
