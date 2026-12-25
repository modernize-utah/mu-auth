import { GET, POST } from "@/app/api/auth/create-child/route";
import { CREATE_CHILD_CONTRACT } from "@/server/auth/child-accounts";
import { getAuth } from "@/server/auth/auth";
import { createChildForParent } from "@/server/auth/child-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/child-runtime", () => ({ createChildForParent: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_parent" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/create-child", () => {
  it("returns the create-child contract", async () => {
    const response = await GET(jsonRequest("/api/auth/create-child", "GET"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(CREATE_CHILD_CONTRACT);
  });

  it("requires a signed-in parent", async () => {
    getSession.mockResolvedValue(null);
    expect((await GET(jsonRequest("/api/auth/create-child", "GET"))).status).toBe(401);
    expect((await POST(jsonRequest("/api/auth/create-child", "POST", {}))).status).toBe(401);
  });

  it("accepts a parent OAuth access token", async () => {
    getSession.mockResolvedValue(null);
    userInfo.mockResolvedValue({ ok: true, profile: { sub: "user_parent" } });
    const response = await GET(
      jsonRequest("/api/auth/create-child", "GET", undefined, { authorization: "Bearer access-token" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(CREATE_CHILD_CONTRACT);
    expect(userInfo).toHaveBeenCalledWith("access-token");
  });

  it("creates a child account for the signed-in parent", async () => {
    const child = {
      id: "user_child",
      username: "kid.one",
      firstName: "Ada",
      lastName: "Lovelace",
      allowOauth: false,
      childAccountEmail: null,
    };
    jest.mocked(createChildForParent).mockResolvedValue(child);
    const body = {
      username: "kid.one",
      password: "correct-horse-battery",
      parentAccountEmail: "parent@example.com",
      firstName: "Ada",
      lastName: "Lovelace",
    };

    const response = await POST(jsonRequest("/api/auth/create-child", "POST", body));
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ child });
    expect(createChildForParent).toHaveBeenCalledWith("user_parent", body);
  });
});
