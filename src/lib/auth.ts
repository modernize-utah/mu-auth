import { randomBytes } from "node:crypto";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { jwt } from "better-auth/plugins/jwt";
import { magicLink } from "better-auth/plugins/magic-link";
import { username } from "better-auth/plugins/username";
import { configuredSocialProviders, trustedOAuthProviderIds } from "@/lib/providers";
import type { PrismaClient } from "@/generated/prisma/client";
import { publishMagicMailLink } from "@/server/auth/magic-mail";
import { sendAuthEmail } from "@/server/auth/mailer";
import { getPrisma } from "@/server/db/client";
import { ensurePersonalTenant, findTenantIdForUser } from "@/server/db/records";

const globalForAuth = globalThis as unknown as { authSecret?: string };

function authSecret() {
  if (process.env.BETTER_AUTH_SECRET) {
    return process.env.BETTER_AUTH_SECRET;
  }
  if (!globalForAuth.authSecret) {
    globalForAuth.authSecret = randomBytes(32).toString("base64url");
  }
  return globalForAuth.authSecret;
}

function lazyPrisma(): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get(_target, property) {
      const client = getPrisma() as unknown as Record<PropertyKey, unknown>;
      const value = client[property];
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
}

function socialProviders() {
  const providers: Record<string, { clientId: string; clientSecret: string }> = {};
  for (const provider of configuredSocialProviders()) {
    if (provider.authenticator === "instagram") {
      continue;
    }
    const clientId = process.env[provider.envId];
    const clientSecret = process.env[provider.envSecret];
    if (!clientId || !clientSecret) {
      continue;
    }
    providers[provider.provider] = { clientId, clientSecret };
  }
  return Object.keys(providers).length > 0 ? providers : undefined;
}

function instagramProvider() {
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

function buildAuth() {
  const baseURL = process.env.BETTER_AUTH_URL;
  const instagram = instagramProvider();

  return betterAuth({
    appName: "Modernize Utah",
    baseURL,
    trustedOrigins: [
      baseURL,
      "https://mu-auth.org",
      "https://www.mu-auth.org",
      "https://mu-auth.vercel.app",
    ].filter((origin): origin is string => Boolean(origin)),
    secret: authSecret(),
    database: prismaAdapter(lazyPrisma(), { provider: "postgresql" }),
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/username") {
          throw APIError.from("NOT_FOUND", {
            code: "USERNAME_SIGN_IN_DISABLED",
            message: "Username sign-in is not available",
          });
        }
        const body = ctx.body;
        if (
          ctx.path === "/sign-up/email" &&
          body &&
          typeof body === "object" &&
          "username" in body &&
          body.username
        ) {
          throw APIError.from("BAD_REQUEST", {
            code: "USERNAME_SIGN_UP_DISABLED",
            message: "Sign-up does not accept a username",
          });
        }
      }),
    },
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: trustedOAuthProviderIds(),
        // Match an existing person by the provider email even when this portal has not verified that address yet.
        requireLocalEmailVerified: false,
      },
    },
    socialProviders: socialProviders(),
    session: {
      additionalFields: {
        activeTenantId: {
          type: "string",
          required: false,
          input: false,
        },
        authenticator: {
          type: "string",
          required: false,
          input: false,
        },
      },
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await ensurePersonalTenant({
              id: user.id,
              email: user.email,
              name: user.name,
            });
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const tenantId =
              (await findTenantIdForUser(session.userId)) ??
              (await ensurePersonalTenant({
                id: session.userId,
                email: `${session.userId}@users.local`,
                name: "Workspace",
              }));
            return { data: { ...session, activeTenantId: tenantId } };
          },
        },
      },
    },
    plugins: [
      username({ minUsernameLength: 3, maxUsernameLength: 30 }),
      magicLink({
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          const link = await publishMagicMailLink(url);
          await sendAuthEmail({
            to: email,
            subject: "Your sign-in link",
            text: `Open this link to sign in. It expires in 5 minutes.\n\n${link}`,
          });
        },
      }),
      emailOTP({
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp, type }) {
          const subject =
            type === "sign-in"
              ? "Your sign-in code"
              : type === "forget-password"
                ? "Your password reset code"
                : "Your verification code";
          await sendAuthEmail({
            to: email,
            subject,
            text: `Your code is ${otp}. It expires in 5 minutes.`,
          });
        },
      }),
      jwt({
        jwt: {
          issuer: baseURL,
          audience: baseURL,
          expirationTime: "15m",
          definePayload: ({ user, session }) => {
            const tenantId = session.activeTenantId;
            if (typeof tenantId !== "string" || tenantId.length === 0) {
              return { email: user.email };
            }
            return { email: user.email, tenantId };
          },
        },
      }),
      ...(instagram ? [instagram] : []),
      nextCookies(),
    ],
  });
}

export function authConfigured() {
  return Boolean(process.env.BETTER_AUTH_SECRET && process.env.DATABASE_URL);
}

const globalForBuiltAuth = globalThis as unknown as { builtAuth?: ReturnType<typeof buildAuth> };

export function getAuth() {
  if (!authConfigured()) {
    return null;
  }
  if (!globalForBuiltAuth.builtAuth) {
    globalForBuiltAuth.builtAuth = buildAuth();
  }
  return globalForBuiltAuth.builtAuth;
}

export const auth = getAuth();
