import { GET, POST } from "@/app/api/auth/create-pincode/route";
import { CREATE_PINCODE_CONTRACT } from "@/server/auth/pincode";
import { getAuth } from "@/server/auth/auth";
import { createPincodeForUser } from "@/server/auth/pincode-runtime";
import { getOauthService } from "@/server/oauth/runtime";
import { jsonRequest } from "@/test/requests";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@/server/auth/pincode-runtime", () => ({ createPincodeForUser: jest.fn() }));
jest.mock("@/server/oauth/runtime", () => ({ getOauthService: jest.fn() }));

const getSession = jest.fn();
const userInfo = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
  getSession.mockResolvedValue({ user: { id: "user_1" } });
  jest.mocked(getOauthService).mockReturnValue({ userInfo } as never);
});

describe("/api/auth/create-pincode", () => {
  it("returns the create-pincode contract", async () => {
    const response = await GET(jsonRequest("/api/auth/create-pincode", "GET"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(CREATE_PINCODE_CONTRACT);
  });

  it("requires a signed-in person", async () => {
    getSession.mockResolvedValue(null);
    expect((await GET(jsonRequest("/api/auth/create-pincode", "GET"))).status).toBe(401);
    expect((await POST(jsonRequest("/api/auth/create-pincode", "POST", { pincode: "482917" }))).status).toBe(401);
  });

  it("accepts an OAuth access token", async () => {
    getSession.mockResolvedValue(null);
    userInfo.mockResolvedValue({ ok: true, profile: { sub: "user_1" } });
    const response = await GET(
      jsonRequest("/api/auth/create-pincode", "GET", undefined, { authorization: "Bearer access-token" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(CREATE_PINCODE_CONTRACT);
    expect(userInfo).toHaveBeenCalledWith("access-token");
  });

  it("creates a pincode for the signed-in person", async () => {
    jest.mocked(createPincodeForUser).mockResolvedValue({ status: true, userId: "user_1" });
    const body = { pincode: "482917" };
    const response = await POST(jsonRequest("/api/auth/create-pincode", "POST", body));
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ status: true, userId: "user_1" });
    expect(createPincodeForUser).toHaveBeenCalledWith("user_1", body);
  });
});
