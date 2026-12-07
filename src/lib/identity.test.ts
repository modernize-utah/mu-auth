import { identityNeedsDetails } from "@/lib/identity";
import { SOCIAL_PROVIDERS, trustedOAuthProviderIds } from "@/lib/providers";

describe("oauth identity", () => {
  it("trusts every configured provider when linking by email", () => {
    expect(trustedOAuthProviderIds()).toEqual(SOCIAL_PROVIDERS.map((item) => item.provider));
    expect(trustedOAuthProviderIds()).toContain("google");
    expect(trustedOAuthProviderIds()).toContain("instagram");
  });

  it("asks for a name the provider did not supply", () => {
    expect(identityNeedsDetails({ name: "Jason", username: null })).toBe(false);
    expect(identityNeedsDetails({ name: "  ", username: "jason" })).toBe(true);
    expect(identityNeedsDetails({ name: null })).toBe(true);
  });
});
