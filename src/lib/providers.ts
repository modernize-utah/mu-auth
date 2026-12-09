export const AUTHENTICATORS = [
  "username-password",
  "email-password",
  "otp",
  "passkey",
  "email-authenticator",
  "google",
  "facebook",
  "instagram",
  "x",
  "apple",
  "linkedin",
  "github",
  "microsoft",
  "prisma",
] as const;

export type Authenticator = (typeof AUTHENTICATORS)[number];

export const LOCAL_AUTHENTICATORS = ["email-password", "otp", "passkey", "email-authenticator"] as const satisfies readonly Authenticator[];

export function isAuthenticator(value: string): value is Authenticator {
  return (AUTHENTICATORS as readonly string[]).includes(value);
}

export const AUTHENTICATOR_LABELS: Record<Authenticator, string> = {
  "username-password": "Username and password",
  "email-password": "Email and password",
  otp: "Email code",
  passkey: "Passkey",
  "email-authenticator": "Email and authenticator",
  google: "Google",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  apple: "Apple",
  linkedin: "LinkedIn",
  github: "GitHub",
  microsoft: "Microsoft",
  prisma: "Prisma",
};

export const SOCIAL_PROVIDERS = [
  {
    authenticator: "google",
    provider: "google",
    label: "Google",
    envId: "GOOGLE_CLIENT_ID",
    envSecret: "GOOGLE_CLIENT_SECRET",
  },
  {
    authenticator: "facebook",
    provider: "facebook",
    label: "Facebook",
    envId: "FACEBOOK_CLIENT_ID",
    envSecret: "FACEBOOK_CLIENT_SECRET",
  },
  {
    authenticator: "instagram",
    provider: "instagram",
    label: "Instagram",
    envId: "INSTAGRAM_CLIENT_ID",
    envSecret: "INSTAGRAM_CLIENT_SECRET",
  },
  {
    authenticator: "x",
    provider: "twitter",
    label: "X",
    envId: "X_CLIENT_ID",
    envSecret: "X_CLIENT_SECRET",
  },
  {
    authenticator: "apple",
    provider: "apple",
    label: "Apple",
    envId: "APPLE_CLIENT_ID",
    envSecret: "APPLE_CLIENT_SECRET",
  },
  {
    authenticator: "linkedin",
    provider: "linkedin",
    label: "LinkedIn",
    envId: "LINKEDIN_CLIENT_ID",
    envSecret: "LINKEDIN_CLIENT_SECRET",
  },
  {
    authenticator: "github",
    provider: "github",
    label: "GitHub",
    envId: "GITHUB_CLIENT_ID",
    envSecret: "GITHUB_CLIENT_SECRET",
  },
  {
    authenticator: "microsoft",
    provider: "microsoft",
    label: "Microsoft",
    envId: "MICROSOFT_CLIENT_ID",
    envSecret: "MICROSOFT_CLIENT_SECRET",
  },
  {
    authenticator: "prisma",
    provider: "prisma",
    label: "Prisma",
    envId: "PRISMA_CLIENT_ID",
    envSecret: "PRISMA_CLIENT_SECRET",
  },
] as const;

/** Prisma Console registers this redirect URI. Production is https://mu-auth.org/api/auth/callbacks/prisma. */
export const PRISMA_CALLBACK_PATH = "/api/auth/callbacks/prisma";

export function prismaCallbackURL(baseURL: string | undefined) {
  const origin = (baseURL || "https://mu-auth.org").replace(/\/$/, "");
  return `${origin}${PRISMA_CALLBACK_PATH}`;
}

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

/** Personal Microsoft accounts. The Entra app user audience is Consumer, which rejects /common. */
export const MICROSOFT_TENANT_ID = "consumers";

export function trustedOAuthProviderIds(): string[] {
  return SOCIAL_PROVIDERS.map((item) => item.provider);
}

export function configuredSocialProviders(env: Record<string, string | undefined> = process.env): SocialProvider[] {
  return SOCIAL_PROVIDERS.filter((item) => env[item.envId] && env[item.envSecret]);
}

export function providerConnectionLabel(providerId: string): string {
  if (providerId === "credential") {
    return "Password";
  }
  if (providerId === "twitter") {
    return "X";
  }
  const match = SOCIAL_PROVIDERS.find((item) => item.provider === providerId);
  return match?.label ?? providerId;
}
