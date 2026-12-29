import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import { metric } from "@vercel/functions";
import { APIError, createAuthEndpoint, createAuthMiddleware } from "better-auth/api";
import { deleteSessionCookie, expireCookie, setSessionCookie } from "better-auth/cookies";
import { symmetricDecrypt } from "better-auth/crypto";
import * as z from "zod";
import { disabledFactorMessage, passkeySignInAllowed, passwordSecondStep, settingsFromFlags } from "@/lib/auth-factors";
import { emailCodeSignInAllowed } from "@/server/auth/child-accounts";
import { sendAuthEmail } from "@/server/auth/mailer";
import { findFactorFlagsByEmail, readFactorSettings, reconcileFactorSettings } from "@/server/auth/factor-store";
import { getPrisma } from "@/server/db/client";

const SECOND_FACTOR_COOKIE = "second_factor";
const CHALLENGE_SECONDS = 5 * 60;
const MAX_ATTEMPTS = 5;
const REJECTED = "That email or code was not accepted.";
const CAPABILITY_PATHS = new Set([
  "/passkey/delete-passkey",
  "/two-factor/disable",
  "/two-factor/verify-totp",
  "/unlink-account",
]);

type PendingSecondFactor = {
  userId: string;
  method: "otp" | "passkey";
  otpHash: string | null;
  attempts: number;
};

function hashCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

function hashesMatch(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function parsePending(value: string): PendingSecondFactor | null {
  try {
    const parsed = JSON.parse(value) as Partial<PendingSecondFactor>;
    if ((parsed.method !== "otp" && parsed.method !== "passkey") || typeof parsed.userId !== "string") {
      return null;
    }
    return {
      userId: parsed.userId,
      method: parsed.method,
      otpHash: typeof parsed.otpHash === "string" ? parsed.otpHash : null,
      attempts: typeof parsed.attempts === "number" ? parsed.attempts : 0,
    };
  } catch {
    return null;
  }
}

async function totpMatches(key: Parameters<typeof symmetricDecrypt>[0]["key"], stored: string, code: string) {
  let secret: string | Uint8Array = await symmetricDecrypt({ key, data: stored });
  if (secret.startsWith("base32:")) {
    secret = base32.decode(secret.slice("base32:".length).toUpperCase());
  }
  return createOTP(secret, { digits: 6, period: 30 }).verify(code);
}

type FactorHookContext = {
  path?: string;
  body?: unknown;
  context: {
    secret: string;
    secretConfig: Parameters<typeof symmetricDecrypt>[0]["key"];
    session?: { user: { id: string } } | null;
    newSession: { user: { id: string; email: string }; session: { token: string } } | null;
    setNewSession?: (session: null) => void;
    createAuthCookie: (name: string, override?: { maxAge?: number }) => { name: string; attributes: Parameters<FactorHookContext["setSignedCookie"]>[3] };
    internalAdapter: {
      deleteSession: (token: string) => Promise<unknown>;
      createSession: (userId: string) => Promise<{ token: string } | null>;
      findUserById: (userId: string) => Promise<{ id: string; email: string } | null>;
      createVerificationValue: (value: { identifier: string; value: string; expiresAt: Date }) => Promise<unknown>;
      findVerificationValue: (identifier: string) => Promise<{ value: string } | null>;
      consumeVerificationValue: (identifier: string) => Promise<unknown>;
    };
  };
  json: (body: unknown) => unknown;
  getSignedCookie: (name: string, secret: string) => Promise<string | false | null | undefined>;
  setSignedCookie: (name: string, value: string, secret: string, attributes: { maxAge?: number; path?: string }) => Promise<unknown>;
};

function challengeCookie(ctx: FactorHookContext) {
  return ctx.context.createAuthCookie(SECOND_FACTOR_COOKIE, { maxAge: CHALLENGE_SECONDS });
}

async function readPending(ctx: FactorHookContext): Promise<{ identifier: string; pending: PendingSecondFactor } | null> {
  const cookie = challengeCookie(ctx);
  const identifier = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
  if (!identifier) {
    return null;
  }
  const row = await ctx.context.internalAdapter.findVerificationValue(identifier);
  const pending = row ? parsePending(row.value) : null;
  if (!pending) {
    return null;
  }
  return { identifier, pending };
}

async function dropNewSession(ctx: FactorHookContext) {
  const created = ctx.context.newSession;
  if (!created) {
    return;
  }
  deleteSessionCookie(ctx as never, true);
  await ctx.context.internalAdapter.deleteSession(created.session.token);
  ctx.context.setNewSession?.(null);
}

async function openSecondStep(ctx: FactorHookContext, user: { id: string; email: string }, method: "otp" | "passkey") {
  await dropNewSession(ctx);
  const code = method === "otp" ? String(randomInt(0, 1_000_000)).padStart(6, "0") : null;
  const identifier = `second-factor-${randomBytes(24).toString("base64url")}`;
  const pending: PendingSecondFactor = {
    userId: user.id,
    method,
    otpHash: code ? hashCode(code) : null,
    attempts: 0,
  };
  await ctx.context.internalAdapter.createVerificationValue({
    identifier,
    value: JSON.stringify(pending),
    expiresAt: new Date(Date.now() + CHALLENGE_SECONDS * 1000),
  });
  const cookie = challengeCookie(ctx);
  await ctx.setSignedCookie(cookie.name, identifier, ctx.context.secret, cookie.attributes);
  if (code) {
    await sendAuthEmail({
      to: user.email,
      subject: "Your sign-in code",
      text: `Your code is ${code}. It expires in 5 minutes.`,
    });
  }
  return ctx.json({ secondFactor: method });
}

async function createUserSession(ctx: FactorHookContext, userId: string) {
  const session = await ctx.context.internalAdapter.createSession(userId);
  const user = await ctx.context.internalAdapter.findUserById(userId);
  if (!session || !user) {
    throw APIError.from("INTERNAL_SERVER_ERROR", { message: "Could not start the session.", code: "SESSION_NOT_CREATED" });
  }
  await setSessionCookie(ctx as never, { session: session as never, user: user as never });
  return ctx.json({ status: true });
}

export function authFactors() {
  return {
    id: "auth-factors",
    endpoints: {
      signInEmailAuthenticator: createAuthEndpoint(
        "/sign-in/email-authenticator",
        {
          method: "POST",
          body: z.object({
            email: z.string().trim().email(),
            code: z.string().trim().min(6).max(10),
          }),
        },
        async (ctx) => {
          const hookCtx = ctx as unknown as FactorHookContext;
          const found = await findFactorFlagsByEmail(ctx.body.email);
          const factors = found ? settingsFromFlags(found) : null;
          const secret = found
            ? await getPrisma().twoFactor.findFirst({
                where: { userId: found.id, verified: true },
                select: { secret: true },
              })
            : null;
          const accepted =
            factors?.singleFactors.includes("email-authenticator") &&
            secret &&
            (await totpMatches(hookCtx.context.secretConfig, secret.secret, ctx.body.code));
          metric("auth_email_authenticator_sign_in", 1, { outcome: accepted ? "accepted" : "rejected" });
          if (!found || !accepted) {
            throw APIError.from("UNAUTHORIZED", { message: REJECTED, code: "EMAIL_AUTHENTICATOR_REJECTED" });
          }
          return createUserSession(hookCtx, found.id);
        },
      ),
      verifySecondFactorOtp: createAuthEndpoint(
        "/sign-in/second-factor/otp",
        {
          method: "POST",
          body: z.object({ code: z.string().trim().min(6).max(10) }),
        },
        async (ctx) => {
          const hookCtx = ctx as unknown as FactorHookContext;
          const current = await readPending(hookCtx);
          if (!current || current.pending.method !== "otp" || !current.pending.otpHash) {
            throw APIError.from("BAD_REQUEST", { message: "Enter your password again, then the email code.", code: "SECOND_FACTOR_EXPIRED" });
          }
          if (!hashesMatch(current.pending.otpHash, hashCode(ctx.body.code))) {
            const attempts = current.pending.attempts + 1;
            if (attempts >= MAX_ATTEMPTS) {
              await hookCtx.context.internalAdapter.consumeVerificationValue(current.identifier);
              expireCookie(hookCtx as never, challengeCookie(hookCtx) as never);
            } else {
              await getPrisma().verification.updateMany({
                where: { identifier: current.identifier },
                data: { value: JSON.stringify({ ...current.pending, attempts }) },
              });
            }
            metric("auth_second_factor", 1, { method: "otp", outcome: "rejected" });
            throw APIError.from("BAD_REQUEST", { message: "That code was not accepted.", code: "INVALID_CODE" });
          }
          await hookCtx.context.internalAdapter.consumeVerificationValue(current.identifier);
          expireCookie(hookCtx as never, challengeCookie(hookCtx) as never);
          metric("auth_second_factor", 1, { method: "otp", outcome: "accepted" });
          return createUserSession(hookCtx, current.pending.userId);
        },
      ),
    },
    hooks: {
      before: [
        {
          matcher(ctx: { path?: string }) {
            const path = ctx.path ?? "";
            return path === "/sign-in/email" || path === "/sign-in/email-otp" || path === "/email-otp/send-verification-otp";
          },
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body && typeof ctx.body === "object" ? (ctx.body as { email?: unknown; type?: unknown }) : null;
            const email = typeof body?.email === "string" ? body.email : "";
            if (!email) {
              return;
            }
            const found = await findFactorFlagsByEmail(email);
            if (!found) {
              return;
            }
            const path = ctx.path ?? "";
            const otpPath = path === "/sign-in/email-otp" || (path === "/email-otp/send-verification-otp" && body?.type === "sign-in");
            if (otpPath && emailCodeSignInAllowed(found)) {
              return;
            }
            const message = disabledFactorMessage(path, body, settingsFromFlags(found));
            if (message) {
              throw APIError.from("FORBIDDEN", { message, code: "FACTOR_DISABLED" });
            }
          }),
        },
      ],
      after: [
        {
          matcher(ctx: { path?: string }) {
            const path = ctx.path ?? "";
            return path === "/sign-in/email" || path === "/passkey/verify-authentication" || path.startsWith("/callback/");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const hookCtx = ctx as unknown as FactorHookContext;
            const path = ctx.path ?? "";
            const created = hookCtx.context.newSession;
            if (!created) {
              return;
            }
            const factors = await readFactorSettings(created.user.id);
            if (!factors) {
              return;
            }
            if (path === "/sign-in/email") {
              const step = passwordSecondStep(factors);
              if (step) {
                metric("auth_second_factor", 1, { method: step, outcome: "challenged" });
                return openSecondStep(hookCtx, created.user, step);
              }
              return;
            }
            if (path === "/passkey/verify-authentication") {
              const pending = await readPending(hookCtx);
              const pendingPasskey = pending?.pending.method === "passkey" && pending.pending.userId === created.user.id;
              if (!passkeySignInAllowed(factors, Boolean(pendingPasskey))) {
                await dropNewSession(hookCtx);
                throw APIError.from("FORBIDDEN", {
                  message: "This account does not use a passkey to sign in.",
                  code: "FACTOR_DISABLED",
                });
              }
              if (pendingPasskey && pending) {
                await hookCtx.context.internalAdapter.consumeVerificationValue(pending.identifier);
                expireCookie(hookCtx as never, challengeCookie(hookCtx) as never);
              }
              return;
            }
            const message = disabledFactorMessage(path, null, factors);
            if (message) {
              await dropNewSession(hookCtx);
              throw APIError.from("FORBIDDEN", { message, code: "FACTOR_DISABLED" });
            }
          }),
        },
        {
          matcher(ctx: { path?: string }) {
            return CAPABILITY_PATHS.has(ctx.path ?? "");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const hookCtx = ctx as unknown as FactorHookContext;
            const userId = hookCtx.context.session?.user.id ?? hookCtx.context.newSession?.user.id;
            if (!userId) {
              return;
            }
            try {
              await reconcileFactorSettings(userId);
            } catch {
              metric("auth_factor_reconcile", 1, { outcome: "error" });
            }
          }),
        },
      ],
    },
    rateLimit: [
      {
        pathMatcher(path: string) {
          return path === "/sign-in/email-authenticator" || path === "/sign-in/second-factor/otp";
        },
        window: 60,
        max: 5,
      },
    ],
  };
}
