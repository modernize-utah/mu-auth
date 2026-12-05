import { magicMailLink, magicMailOrigin, magicVerifyLocation } from "@/server/auth/magic-mail";

const origin = "https://mu-auth.org";

function verifyUrl(callback: string) {
  const url = new URL("/api/auth/magic-link/verify", origin);
  url.searchParams.set("token", "pSBqouoXGUakruMeggRFkFscpHQkQFgE");
  url.searchParams.set("callbackURL", callback);
  return url.toString();
}

describe("magic mail links", () => {
  it("keeps the verify destination and drops it from the mailed link", () => {
    const callback =
      "/auth/continue?authenticator=magic-link&return_to=" +
      encodeURIComponent(
        "/oauth/authorize?response_type=code&client_id=muc_example&redirect_uri=https://musicallab.org/api/auth/callback/mu-auth&code_challenge=abc&code_challenge_method=S256&state=" +
          "eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0.".repeat(12) +
          "&scope=openid profile email",
      );
    const location = magicVerifyLocation(verifyUrl(callback));
    expect(location).toContain("callbackURL=");
    expect(location).toContain("code_challenge");
    const mailed = magicMailLink(origin, "abcdefghijklmnopqrstuv");
    expect(mailed).toBe("https://mu-auth.org/auth/link/abcdefghijklmnopqrstuv");
    expect(mailed.length).toBeLessThan(80);
    expect(mailed).not.toContain("callbackURL");
    expect(mailed).not.toContain("state");
  });

  it("rejects anything other than the magic-link verify path", () => {
    expect(magicVerifyLocation("https://mu-auth.org/auth/link/abcdefghijklmnopqrstuv")).toBeNull();
    expect(magicMailOrigin("http://evil.example/api/auth/magic-link/verify?token=pSBqouoXGUakruMeggRFkFscpHQkQFgE")).toBeNull();
    expect(magicMailOrigin("https://mu-auth.org/api/auth/magic-link/verify?token=abc")).toBe("https://mu-auth.org");
    expect(magicMailOrigin("http://localhost:3000/api/auth/magic-link/verify?token=abc")).toBe("http://localhost:3000");
    const extra = new URL("/api/auth/magic-link/verify", origin);
    extra.searchParams.set("token", "pSBqouoXGUakruMeggRFkFscpHQkQFgE");
    extra.searchParams.set("next", "https://evil.example");
    expect(magicVerifyLocation(extra.toString())).toBeNull();
  });
});
