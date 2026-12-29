import { GET } from "@/app/auth/continue/route";
import { getAuth } from "@/server/auth/auth";

jest.mock("next/headers", () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));
jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));

const getSession = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  getSession.mockResolvedValue(null);
  jest.mocked(getAuth).mockReturnValue({ api: { getSession } } as never);
});

describe("GET /auth/continue", () => {
  it("clears the real session cookie when the browser is signed out", async () => {
    const response = await GET(
      new Request("https://mu-auth.org/auth/continue?authenticator=otp&return_to=%2Foauth%2Fauthorize%3Fclient_id%3Dmuc_family"),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("error=session");
    const cookies = response.headers.getSetCookie();
    expect(cookies.some((cookie) => cookie.startsWith("__Secure-better-auth.session_token=;"))).toBe(true);
    expect(cookies.every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
  });
});
