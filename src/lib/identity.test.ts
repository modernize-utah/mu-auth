import { identityNeedsDetails } from "@/lib/identity";
import { configuredSocialProviders, MICROSOFT_TENANT_ID, prismaCallbackURL, SOCIAL_PROVIDERS, trustedOAuthProviderIds } from "@/lib/providers";

describe("oauth identity", () => {
  it("trusts every configured provider when linking by email", () => {
    expect(trustedOAuthProviderIds()).toEqual(SOCIAL_PROVIDERS.map((item) => item.provider));
    expect(trustedOAuthProviderIds()).toContain("google");
    expect(trustedOAuthProviderIds()).toContain("instagram");
    expect(trustedOAuthProviderIds()).toContain("prisma");
    expect(prismaCallbackURL("https://mu-auth.org")).toBe("https://mu-auth.org/api/auth/callbacks/prisma");
    expect(prismaCallbackURL("https://mu-auth.org/")).toBe("https://mu-auth.org/api/auth/callbacks/prisma");
    expect(prismaCallbackURL("http://localhost:3000")).toBe("http://localhost:3000/api/auth/callbacks/prisma");
    expect(configuredSocialProviders({ PRISMA_CLIENT_ID: "id", PRISMA_CLIENT_SECRET: "secret" }).map((item) => item.provider)).toContain("prisma");
    expect(configuredSocialProviders({}).some((item) => item.provider === "prisma")).toBe(false);
    expect(MICROSOFT_TENANT_ID).toBe("consumers");
  });

  it("asks for a name the provider did not supply", () => {
    expect(identityNeedsDetails({ name: "Jason", username: null })).toBe(false);
    expect(identityNeedsDetails({ name: "  ", username: "jason" })).toBe(true);
    expect(identityNeedsDetails({ name: null })).toBe(true);
  });
});
