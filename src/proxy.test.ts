import { NextRequest } from "next/server";
import { config, proxy } from "@/proxy";

jest.mock("better-auth/cookies", () => ({
  getSessionCookie: (request: NextRequest) => request.cookies.get("better-auth.session_token")?.value ?? null,
}));

function request(path: string, cookie?: string) {
  return new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie } : {} });
}

describe("proxy", () => {
  it("only matches the signed-in app", () => {
    expect(config.matcher).toEqual(["/app", "/app/:path*"]);
  });

  it("sends a visitor without a session cookie to sign-in", () => {
    const response = proxy(request("/app/accounts"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/sign-in");
  });

  it("lets a request with a session cookie through", () => {
    const response = proxy(request("/app", "better-auth.session_token=abc.def"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("ignores paths outside the app", () => {
    expect(proxy(request("/sign-in")).headers.get("x-middleware-next")).toBe("1");
  });
});
