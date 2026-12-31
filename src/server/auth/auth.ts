import "server-only";
import { randomBytes } from "node:crypto";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { APIError, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { passkey } from "@better-auth/passkey";
import { jwt } from "better-auth/plugins/jwt";
import { twoFactor } from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import { passkeyAmr } from "@/lib/auth-strength";
import { passkeyLabel } from "@/lib/passkey-label";
import { APPLE_ISSUER } from "@/server/auth/apple";
import { consumeSignUpProof, emailChallengePlugin, signUpProof } from "@/server/auth/challenge-plugin";
import { requestAuth } from "@/server/auth/request-auth";
import { APP_NAME } from "@/lib/brand";
import { authCookieAttributes } from "@/lib/embedded-session";
import type { PrismaClient } from "@/generated/prisma/client";
import { rejectUsernameAuth, tenantDatabaseHooks, trustedProvidersFor, validateProviderUser } from "@/server/auth/auth-hooks";
import { childAccountsPlugin } from "@/server/auth/child-plugin";
import { authFactors } from "@/server/auth/factor-plugin";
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
      APPLE_ISSUER,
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
    onAPIError: { errorURL: "/sign-in" },
    user: { validateUserInfo: validateProviderUser },
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        trustedProviders: trustedProvidersFor,
        requireLocalEmailVerified: true,
        // validateProviderUser limits this to Apple.
        allowDifferentEmails: true,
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
        amr: { type: "string", required: false, input: false },
        authTime: { type: "date", required: false, input: false },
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
      emailChallengePlugin(),
      passkey({
        rpName: APP_NAME,
        ...passkeyRelyingParty(baseURL),
        authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "preferred" },
        authentication: {
          afterVerification: async ({ verification }) => {
            (await requestAuth.get()).session = { authenticator: "passkey", amr: passkeyAmr(verification.authenticationInfo.userVerified) };
          },
        },
        registration: {
          requireSession: false,
          resolveUser: ({ ctx, context }) =>
            asPasskeyError(async () => {
              const session = await getAuthoritativeSessionFromCtx(ctx);
              return resolvePasskeyRegistration({
                context,
                sessionUser: session?.user ?? null,
                requireProof: (email) => signUpProof(ctx, email),
                findUserByEmail: async (email) => (await ctx.context.internalAdapter.findUserByEmail(email))?.user ?? null,
              });
            }),
          afterVerification: ({ ctx, user, context, verification }) =>
            asPasskeyError(async () => {
              const session = await getAuthoritativeSessionFromCtx(ctx);
              await createPasskeyRegistrationUser({
                context,
                userId: user.id,
                sessionUserId: session?.user?.id ?? null,
                requireProof: (email) => consumeSignUpProof(ctx, email),
                findUserByEmail: async (email) => (await ctx.context.internalAdapter.findUserByEmail(email))?.user ?? null,
                createUser: (record) => ctx.context.internalAdapter.createUser(record, { method: "passkey" }),
              });
              if (session && (await getPrisma().passkey.count({ where: { userId: session.user.id } })) === 0) {
                await getPrisma().user.updateMany({ where: { id: session.user.id }, data: { factorPasskey: true } });
              }
              const info = verification.registrationInfo;
              (await requestAuth.get()).session = { authenticator: "passkey", amr: passkeyAmr(Boolean(info?.userVerified)) };
              return { name: passkeyLabel({ aaguid: info?.aaguid, deviceType: info?.credentialDeviceType ?? "", backedUp: info?.credentialBackedUp }) };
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
