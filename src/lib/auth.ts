import { randomBytes } from "node:crypto";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { passkey } from "@better-auth/passkey";
import { getAuthoritativeSessionFromCtx } from "better-auth/api";
import { emailOTP } from "better-auth/plugins/email-otp";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { jwt } from "better-auth/plugins/jwt";
import { twoFactor } from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import { readPrismaProfile } from "@/lib/prisma-profile";
import { configuredSocialProviders, MICROSOFT_TENANT_ID, prismaCallbackURL, trustedOAuthProviderIds } from "@/lib/providers";
import { passkeyRelyingParty } from "@/lib/passkey-signup";
import type { PrismaClient } from "@/generated/prisma/client";
import { authFactors } from "@/server/auth/factor-plugin";
import { createPasskeyRegistrationUser, resolvePasskeyRegistration } from "@/server/auth/passkey-signup";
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
  const providers: Record<string, { clientId: string; clientSecret: string; tenantId?: string }> = {};
  for (const provider of configuredSocialProviders()) {
    if (provider.authenticator === "instagram" || provider.authenticator === "prisma") {
      continue;
    }
    const clientId = process.env[provider.envId];
    const clientSecret = process.env[provider.envSecret];
    if (!clientId || !clientSecret) {
      continue;
    }
    providers[provider.provider] =
      provider.provider === "microsoft" ? { clientId, clientSecret, tenantId: MICROSOFT_TENANT_ID } : { clientId, clientSecret };
  }
  return Object.keys(providers).length > 0 ? providers : undefined;
}

function prismaProvider(baseURL: string | undefined) {
  const clientId = process.env.PRISMA_CLIENT_ID;
  const clientSecret = process.env.PRISMA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return null;
  }
  return genericOAuth({
    config: [
      {
        providerId: "prisma",
        clientId,
        clientSecret,
        authorizationUrl: "https://auth.prisma.io/authorize",
        tokenUrl: "https://auth.prisma.io/token",
        // A published Prisma app cannot request OpenID scopes. workspace:admin is the scope that can read /v1/me.
        scopes: ["workspace:admin", "offline_access"],
        redirectURI: prismaCallbackURL(baseURL),
        pkce: true,
        getUserInfo: async (tokens) => {
          if (!tokens.accessToken) {
            return null;
          }
          const response = await fetch("https://api.prisma.io/v1/me", {
            headers: { Authorization: `Bearer ${tokens.accessToken}`, Accept: "application/json" },
          });
          if (!response.ok) {
            return null;
          }
          return readPrismaProfile(await response.json());
        },
      },
    ],
  });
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
  const prisma = prismaProvider(baseURL);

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
      passkey({
        rpName: "Modernize Utah",
        ...passkeyRelyingParty(baseURL),
        registration: {
          requireSession: false,
          resolveUser: async ({ ctx, context }) => {
            try {
              const session = await getAuthoritativeSessionFromCtx(ctx);
              return await resolvePasskeyRegistration({
                context,
                sessionUser: session?.user ?? null,
                findUserByEmail: async (email) => {
                  const found = await ctx.context.internalAdapter.findUserByEmail(email);
                  return found?.user ?? null;
                },
              });
            } catch (error) {
              if (error instanceof APIError) {
                throw error;
              }
              throw APIError.from("BAD_REQUEST", {
                code: "PASSKEY_SIGN_UP_REJECTED",
                message: error instanceof Error ? error.message : "Could not create the passkey.",
              });
            }
          },
          afterVerification: async ({ ctx, user, context }) => {
            try {
              const session = await getAuthoritativeSessionFromCtx(ctx);
              await createPasskeyRegistrationUser({
                context,
                userId: user.id,
                sessionUserId: session?.user?.id ?? null,
                findUserByEmail: async (email) => {
                  const found = await ctx.context.internalAdapter.findUserByEmail(email);
                  return found?.user ?? null;
                },
                createUser: (record) => ctx.context.internalAdapter.createUser(record, { method: "passkey" }),
              });
            } catch (error) {
              if (error instanceof APIError) {
                throw error;
              }
              throw APIError.from("BAD_REQUEST", {
                code: "PASSKEY_SIGN_UP_REJECTED",
                message: error instanceof Error ? error.message : "Could not create the passkey.",
              });
            }
          },
        },
      }),
      twoFactor({
        issuer: "Modernize Utah",
        allowPasswordless: true,
      }),
      authFactors(),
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
      ...(prisma ? [prisma] : []),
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
