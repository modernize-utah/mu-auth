import { GET, POST } from "@/app/api/auth/change-password/route";
import { CHANGE_PASSWORD_CONTRACT } from "@/server/auth/password-check";
import { getAuth } from "@/server/auth/auth";
import { changePasswordForUser } from "@/server/auth/password-check-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/password-check-runtime", () => ({ changePasswordForUser: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_1" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/change-password", () => {
  it("returns the change-password contract", async () => {
    const response = await GET(jsonRequest("/api/auth/change-password", "GET"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(CHANGE_PASSWORD_CONTRACT);
  });

  it("changes the signed-in person's password", async () => {
    jest.mocked(changePasswordForUser).mockResolvedValue({ status: true, userId: "user_1" });
    const body = { currentPassword: "correct-horse-battery", newPassword: "new-correct-horse" };
    const response = await POST(jsonRequest("/api/auth/change-password", "POST", body));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: true, userId: "user_1" });
    expect(changePasswordForUser).toHaveBeenCalledWith("user_1", body);
  });

  it("lets a signed-in child change their own password", async () => {
    getSession.mockResolvedValue({ user: { id: "user_child" } });
    jest.mocked(changePasswordForUser).mockResolvedValue({ status: true, userId: "user_child" });
    const body = { currentPassword: "child-password-1", newPassword: "new-child-password" };
    const response = await POST(jsonRequest("/api/auth/change-password", "POST", body));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: true, userId: "user_child" });
    expect(changePasswordForUser).toHaveBeenCalledWith("user_child", body);
  });
});
