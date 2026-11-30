import { createHash } from "node:crypto";
import { validateAuthorizeRequest, verifyCodeChallenge, parseTokenRequest } from "@/server/oauth/oauth-rules";

const RFC_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const RFC_CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

describe("OAuth 2.1 request rules", () => {
  it("accepts an authorization code request with S256 PKCE and state", () => {
    const result = validateAuthorizeRequest({
      responseType: "code",
      clientId: "muc_exampleclientid1234",
      redirectUri: "https://apps.example.org/callback",
      codeChallenge: RFC_CHALLENGE,
      codeChallengeMethod: "S256",
      state: "state-1",
      scope: "openid email",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.scope).toBe("openid email");
    }
  });

  it("rejects the implicit flow and the plain PKCE method", () => {
    expect(
      validateAuthorizeRequest({
        responseType: "token",
        clientId: "muc_exampleclientid1234",
        redirectUri: "https://apps.example.org/callback",
        state: "state-1",
        codeChallenge: RFC_CHALLENGE,
        codeChallengeMethod: "S256",
      }).ok,
    ).toBe(false);
    const plain = validateAuthorizeRequest({
      responseType: "code",
      clientId: "muc_exampleclientid1234",
      redirectUri: "https://apps.example.org/callback",
      state: "state-1",
      codeChallenge: RFC_CHALLENGE,
      codeChallengeMethod: "plain",
    });
    expect(plain.ok).toBe(false);
    if (!plain.ok) {
      expect(plain.error).toBe("invalid_request");
    }
  });

  it("requires a code verifier on the authorization code grant", () => {
    const params = new URLSearchParams({
      grant_type: "authorization_code",
      code: "mucode_abc",
      redirect_uri: "https://apps.example.org/callback",
      client_id: "muc_exampleclientid1234",
    });
    const missing = parseTokenRequest(params);
    expect(missing.ok).toBe(false);
    params.set("code_verifier", RFC_VERIFIER);
    expect(parseTokenRequest(params).ok).toBe(true);
  });

  it("verifies the RFC 7636 S256 challenge and rejects a different verifier", () => {
    expect(verifyCodeChallenge(RFC_VERIFIER, RFC_CHALLENGE)).toBe(true);
    const other = createHash("sha256").update("another-verifier-that-is-long-enough-for-pkce").digest("base64url");
    expect(verifyCodeChallenge(RFC_VERIFIER, other)).toBe(false);
    expect(verifyCodeChallenge("short", RFC_CHALLENGE)).toBe(false);
  });
});
