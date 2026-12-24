import { identityNeedsDetails } from "@/lib/identity";
import { MICROSOFT_TENANT_ID, SOCIAL_PROVIDERS, trustedOAuthProviderIds } from "@/lib/auth-providers";

describe("oauth identity", () => {
  it("trusts every configured provider when linking by email", () => {
    expect(trustedOAuthProviderIds()).toEqual(SOCIAL_PROVIDERS.map((item) => item.provider));
    expect(trustedOAuthProviderIds()).toContain("google");
    expect(trustedOAuthProviderIds()).toContain("instagram");
    expect(MICROSOFT_TENANT_ID).toBe("consumers");
  });

  it("asks for a name the provider did not supply", () => {
    expect(identityNeedsDetails({ name: "Jason", username: null })).toBe(false);
    expect(identityNeedsDetails({ name: "  ", username: "jason" })).toBe(true);
    expect(identityNeedsDetails({ name: null })).toBe(true);
  });
});
