import { authCookieAttributes, missingSessionSignInUrl, signInErrorMessage } from "@/lib/embedded-session";

describe("embedded sign-in session", () => {
  it("lets an https frame store the session cookie", () => {
    expect(authCookieAttributes("https://mu-auth.org")).toEqual({
      sameSite: "none",
      secure: true,
      partitioned: true,
    });
    expect(authCookieAttributes("http://localhost:3000")).toEqual({
      sameSite: "none",
      secure: true,
      partitioned: true,
    });
  });

  it("keeps plain http cookies on the same site", () => {
    expect(authCookieAttributes("http://192.168.0.20:3000")).toEqual({ sameSite: "lax" });
  });

  it("sends a signed-out frame back to sign-in with an error", () => {
    const url = missingSessionSignInUrl(
      "https://mu-auth.org/auth/continue",
      "/oauth/authorize?client_id=muc_music&response_type=code",
    );
    expect(url.pathname).toBe("/sign-in");
    expect(url.searchParams.get("client_id")).toBe("muc_music");
    expect(url.searchParams.get("error")).toBe("session");
    expect(signInErrorMessage("session")).toBe(
      "Sign-in could not be saved in this browser. Allow cookies for this site, then try again.",
    );
  });
});
