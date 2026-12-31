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
] as const;

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

/** Personal Microsoft accounts. The Entra app user audience is Consumer, which rejects /common. */
export const MICROSOFT_TENANT_ID = "consumers";

export function trustedOAuthProviderIds(): string[] {
  return SOCIAL_PROVIDERS.map((item) => item.provider);
}

type Env = Record<string, string | undefined>;

export function appleKeyConfigured(env: Env = process.env): boolean {
  return Boolean(env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY);
}

export function configuredSocialProviders(env: Env = process.env): SocialProvider[] {
  return SOCIAL_PROVIDERS.filter((item) => (env[item.envId] && env[item.envSecret]) || (item.provider === "apple" && appleKeyConfigured(env)));
}

/**
 * Orders and filters providers for one application. In iOS mode Apple comes first, and
 * other providers are hidden when Apple is unavailable (App Review Guideline 4.8).
 */
export function visibleSocialProviders<T extends { authenticator: string }>(
  providers: readonly T[],
  policy: { iosLoginMode?: boolean; hideSocialLogin?: boolean },
): T[] {
  if (policy.hideSocialLogin) {
    return [];
  }
  const apple = providers.filter((item) => item.authenticator === "apple");
  if (policy.iosLoginMode && apple.length === 0) {
    return [];
  }
  return [...apple, ...providers.filter((item) => item.authenticator !== "apple")];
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
