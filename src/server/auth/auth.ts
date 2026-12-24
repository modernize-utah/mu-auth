import "server-only";
import { randomBytes } from "node:crypto";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { APIError, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { passkey } from "@better-auth/passkey";
import { emailOTP } from "better-auth/plugins/email-otp";
import { jwt } from "better-auth/plugins/jwt";
import { twoFactor } from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import { trustedOAuthProviderIds } from "@/lib/auth-providers";
import { APP_NAME } from "@/lib/brand";
import { authCookieAttributes } from "@/lib/embedded-session";
import type { PrismaClient } from "@/generated/prisma/client";
import { otpSubject, rejectUsernameAuth, tenantDatabaseHooks } from "@/server/auth/auth-hooks";
import { childAccountsPlugin } from "@/server/auth/child-plugin";
import { authFactors } from "@/server/auth/factor-plugin";
import { sendAuthEmail } from "@/server/auth/mailer";
import {
  createPasskeyRegistrationUser,
  passkeyRelyingParty,
  resolvePasskeyRegistration,
} from "@/server/auth/passkey-signup";
import { instagramProvider, socialProviders } from "@/server/auth/social-providers";
import { getPrisma } from "@/server/db/client";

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

async function asPasskeyError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof APIError) {
      throw error;
    }
    throw APIError.from("BAD_REQUEST", {
      code: "PASSKEY_SIGN_UP_REJECTED",
      message: error instanceof Error ? error.message : "Could not create the passkey.",
    });
  }
}

function buildAuth() {
  const baseURL = process.env.BETTER_AUTH_URL;
  const instagram = instagramProvider();

  return betterAuth({
    appName: APP_NAME,
    baseURL,
    trustedOrigins: [
      baseURL,
      "https://mu-auth.org",
      "https://www.mu-auth.org",
      "https://mu-auth.vercel.app",
    ].filter((origin): origin is string => Boolean(origin)),
    secret: authSecret(),
    advanced: {
      defaultCookieAttributes: authCookieAttributes(baseURL),
    },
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
      before: rejectUsernameAuth,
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
    databaseHooks: tenantDatabaseHooks,
    plugins: [
      username({ minUsernameLength: 3, maxUsernameLength: 30 }),
      emailOTP({
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp, type }) {
          await sendAuthEmail({
            to: email,
            subject: otpSubject(type),
            text: `Your code is ${otp}. It expires in 5 minutes.`,
          });
        },
      }),
      passkey({
        rpName: APP_NAME,
        ...passkeyRelyingParty(baseURL),
        registration: {
          requireSession: false,
          resolveUser: ({ ctx, context }) =>
            asPasskeyError(async () => {
              const session = await getAuthoritativeSessionFromCtx(ctx);
              return resolvePasskeyRegistration({
                context,
                sessionUser: session?.user ?? null,
                findUserByEmail: async (email) => (await ctx.context.internalAdapter.findUserByEmail(email))?.user ?? null,
              });
            }),
          afterVerification: ({ ctx, user, context }) =>
            asPasskeyError(async () => {
              const session = await getAuthoritativeSessionFromCtx(ctx);
              await createPasskeyRegistrationUser({
                context,
                userId: user.id,
                sessionUserId: session?.user?.id ?? null,
                findUserByEmail: async (email) => (await ctx.context.internalAdapter.findUserByEmail(email))?.user ?? null,
                createUser: (record) => ctx.context.internalAdapter.createUser(record, { method: "passkey" }),
              });
            }),
        },
      }),
      twoFactor({
        issuer: APP_NAME,
        allowPasswordless: true,
      }),
      authFactors(),
      childAccountsPlugin(),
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
