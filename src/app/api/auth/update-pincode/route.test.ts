import { GET, PATCH } from "@/app/api/auth/update-pincode/route";
import { UPDATE_PINCODE_CONTRACT } from "@/server/auth/pincode";
import { getAuth } from "@/server/auth/auth";
import { updatePincodeForUser } from "@/server/auth/pincode-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/pincode-runtime", () => ({ updatePincodeForUser: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_1" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/update-pincode", () => {
  it("returns the update-pincode contract", async () => {
    const response = await GET(jsonRequest("/api/auth/update-pincode", "GET"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(UPDATE_PINCODE_CONTRACT);
  });

  it("requires a signed-in person", async () => {
    getSession.mockResolvedValue(null);
    expect((await GET(jsonRequest("/api/auth/update-pincode", "GET"))).status).toBe(401);
    expect((await PATCH(jsonRequest("/api/auth/update-pincode", "PATCH", { pincode: "610384" }))).status).toBe(401);
  });

  it("accepts an OAuth access token", async () => {
    getSession.mockResolvedValue(null);
    userInfo.mockResolvedValue({ ok: true, profile: { sub: "user_1" } });
    const response = await GET(
      jsonRequest("/api/auth/update-pincode", "GET", undefined, { authorization: "Bearer access-token" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(UPDATE_PINCODE_CONTRACT);
    expect(userInfo).toHaveBeenCalledWith("access-token");
  });

  it("updates a pincode for the signed-in person", async () => {
    jest.mocked(updatePincodeForUser).mockResolvedValue({ status: true, userId: "user_1" });
    const body = { pincode: "610384" };
    const response = await PATCH(jsonRequest("/api/auth/update-pincode", "PATCH", body));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: true, userId: "user_1" });
    expect(updatePincodeForUser).toHaveBeenCalledWith("user_1", body);
  });
});
