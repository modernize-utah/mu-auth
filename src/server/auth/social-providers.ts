import "server-only";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { configuredSocialProviders, MICROSOFT_TENANT_ID } from "@/lib/auth-providers";
import { appleClientSecret, appleProfile } from "@/server/auth/apple";

type SocialProviderConfig = {
  clientId: string;
  clientSecret: string;
  tenantId?: string;
  prompt?: "select_account";
  disableIdTokenSignIn?: boolean;
  mapProfileToUser?: typeof appleProfile;
};

export function socialProviders() {
  const providers: Record<string, SocialProviderConfig> = {};
  for (const provider of configuredSocialProviders()) {
    if (provider.authenticator === "instagram") {
      continue;
    }
    const clientId = process.env[provider.envId];
    if (provider.provider === "apple" && clientId) {
      providers.apple = {
        clientId,
        // Better Auth reads this on every exchange, so the secret renews itself.
        get clientSecret() {
          return appleClientSecret();
        },
        disableIdTokenSignIn: true,
        mapProfileToUser: appleProfile,
      };
      continue;
    }
    const clientSecret = process.env[provider.envSecret];
    if (!clientId || !clientSecret) {
      continue;
    }
    providers[provider.provider] =
      provider.provider === "microsoft"
        ? { clientId, clientSecret, tenantId: MICROSOFT_TENANT_ID }
        : provider.provider === "google"
          ? { clientId, clientSecret, prompt: "select_account" }
          : { clientId, clientSecret };
  }
  return Object.keys(providers).length > 0 ? providers : undefined;
}

export function instagramProvider() {
  const clientId = process.env.INSTAGRAM_CLIENT_ID;
  const clientSecret = process.env.INSTAGRAM_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return null;
  }
  return genericOAuth({
    config: [
      {
        providerId: "instagram",
        clientId,
        clientSecret,
        authorizationUrl: "https://www.instagram.com/oauth/authorize",
        tokenUrl: "https://api.instagram.com/oauth/access_token",
        scopes: ["instagram_business_basic"],
        pkce: true,
        getUserInfo: async (tokens) => {
          if (!tokens.accessToken) {
            return null;
          }
          const response = await fetch(
            `https://graph.instagram.com/me?fields=id,username,name&access_token=${encodeURIComponent(tokens.accessToken)}`,
          );
          if (!response.ok) {
            return null;
          }
          const profile = (await response.json()) as { id?: string; username?: string; name?: string };
          if (!profile.id) {
            return null;
          }
          return {
            id: profile.id,
            name: profile.name || profile.username || "Instagram user",
            email: `${profile.id}@users.instagram.com`,
            emailVerified: false,
          };
        },
      },
    ],
  });
}
