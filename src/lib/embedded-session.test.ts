import {
  authCookieAttributes,
  expiredAuthCookies,
  missingSessionSignInUrl,
  signInErrorMessage,
  withPartitionedAuthCookies,
} from "@/lib/embedded-session";

describe("embedded sign-in session", () => {
  it("lets an https page store a cross-site session cookie", () => {
    expect(authCookieAttributes("https://mu-auth.org")).toEqual({
      sameSite: "none",
      secure: true,
    });
    expect(authCookieAttributes("http://localhost:3000")).toEqual({
      sameSite: "none",
      secure: true,
    });
  });

  it("keeps plain http cookies on the same site", () => {
    expect(authCookieAttributes("http://192.168.0.20:3000")).toEqual({ sameSite: "lax" });
  });

  it("expires both the secure cookie and the partitioned copy", () => {
    const cookies = expiredAuthCookies("https://mu-auth.org");
    expect(cookies).toEqual(
      expect.arrayContaining([
        "__Secure-better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=None",
        "__Secure-better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=None; Partitioned",
        "better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=None",
      ]),
    );
  });

  it("adds a partitioned copy of each auth cookie", () => {
    const response = new Response(null, {
      headers: {
        "set-cookie":
          "__Secure-better-auth.session_token=abc; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=None",
      },
    });
    const mirrored = withPartitionedAuthCookies(response, "https://mu-auth.org");
    expect(mirrored.headers.getSetCookie()).toEqual([
      "__Secure-better-auth.session_token=abc; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=None",
      "__Secure-better-auth.session_token=abc; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=None; Partitioned",
    ]);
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
