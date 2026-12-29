import { GET, POST } from "@/app/api/auth/pincode-status/route";
import { getAuth } from "@/server/auth/auth";
import { pincodeStatusForUser } from "@/server/auth/pincode-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/pincode-runtime", () => ({ pincodeStatusForUser: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_1" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/pincode-status", () => {
  it("requires a signed-in person", async () => {
    getSession.mockResolvedValue(null);
    expect((await GET(jsonRequest("/api/auth/pincode-status", "GET"))).status).toBe(401);
    expect((await POST(jsonRequest("/api/auth/pincode-status", "POST", {}))).status).toBe(401);
  });

  it("accepts an OAuth access token", async () => {
    getSession.mockResolvedValue(null);
    userInfo.mockResolvedValue({ ok: true, profile: { sub: "user_1" } });
    jest.mocked(pincodeStatusForUser).mockResolvedValue({ hasPincode: false, userId: "user_1" });
    const response = await POST(
      jsonRequest("/api/auth/pincode-status", "POST", {}, { authorization: "Bearer access-token" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ hasPincode: false, userId: "user_1" });
    expect(userInfo).toHaveBeenCalledWith("access-token");
    expect(pincodeStatusForUser).toHaveBeenCalledWith("user_1", {});
  });

  it("reports whether the signed-in person has a pincode", async () => {
    jest.mocked(pincodeStatusForUser).mockResolvedValue({ hasPincode: true, userId: "user_1" });
    const response = await POST(jsonRequest("/api/auth/pincode-status", "POST", {}));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ hasPincode: true, userId: "user_1" });
    expect(pincodeStatusForUser).toHaveBeenCalledWith("user_1", {});
  });
});
