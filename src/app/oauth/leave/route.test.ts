import { POST } from "@/app/oauth/leave/route";
import { getAuth } from "@/server/auth/auth";
import { formRequest } from "@/test/requests";

jest.mock("@/server/auth/auth", () => ({ getAuth: jest.fn() }));

const handler = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  handler.mockResolvedValue(Response.json({ success: true }));
  jest.mocked(getAuth).mockReturnValue({ handler } as never);
});

function names(response: Response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split("=", 1)[0]);
}

describe("POST /oauth/leave", () => {
  const previousAuthUrl = process.env.BETTER_AUTH_URL;

  afterEach(() => {
    process.env.BETTER_AUTH_URL = previousAuthUrl;
  });

  it("signs out and returns to sign-in for the same application", async () => {
    process.env.BETTER_AUTH_URL = "https://mu-auth.org";
    const response = await POST(
      formRequest("/oauth/leave", {
        next: "/sign-in?client_id=muc_family&return_to=%2Foauth%2Fauthorize%3Fclient_id%3Dmuc_family",
      }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/sign-in?client_id=muc_family&return_to=%2Foauth%2Fauthorize%3Fclient_id%3Dmuc_family",
    );
    expect(handler).toHaveBeenCalled();
    const signOutRequest = handler.mock.calls[0]?.[0] as Request;
    expect(new URL(signOutRequest.url).pathname).toBe("/api/auth/sign-out");
    const cookies = response.headers.getSetCookie();
    expect(names(response)).toEqual(
      expect.arrayContaining([
        "better-auth.session_token",
        "__Secure-better-auth.session_token",
        "better-auth.session_data",
        "__Secure-better-auth.session_data",
      ]),
    );
    expect(cookies.every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
    const tokenCookies = cookies.filter((cookie) => cookie.startsWith("__Secure-better-auth.session_token="));
    expect(tokenCookies.some((cookie) => cookie.includes("Partitioned"))).toBe(true);
    expect(tokenCookies.some((cookie) => !cookie.includes("Partitioned"))).toBe(true);
  });

  it("signs out and returns home", async () => {
    const response = await POST(formRequest("/oauth/leave", { next: "/" }));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("ignores a destination outside the portal", async () => {
    const response = await POST(formRequest("/oauth/leave", { next: "https://evil.example/steal" }));
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });
});
