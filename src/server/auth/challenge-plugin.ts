import "server-only";
import { metric } from "@vercel/functions";
import type { GenericEndpointContext } from "@better-auth/core";
import { createAuthEndpoint, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { expireCookie, setSessionCookie } from "better-auth/cookies";
import * as z from "zod";
import { APP_NAME } from "@/lib/brand";
import { challengeAllowed, ownershipDecision, type ChallengeHandle } from "@/server/auth/email-challenge";
import {
  challenges,
  discardUnprovenCredentials,
  findChallengeAccount,
  heldCredentials,
  markEmailVerified,
  proveCredential,
  resetPassword,
} from "@/server/auth/identity-store";
import { asAuthError, requestAuth } from "@/server/auth/request-auth";
import { HttpError } from "@/server/http/errors";
import { findPublicClient } from "@/server/oauth/oauth-repository";

const cookieFor = (ctx: GenericEndpointContext) => ctx.context.createAuthCookie("email_challenge", { maxAge: 600 });

export async function readChallengeCookie(ctx: GenericEndpointContext) {
  return (await ctx.getSignedCookie(cookieFor(ctx).name, ctx.context.secret)) || null;
}

/** Requires that this browser verified `email` for sign-up. */
export async function signUpProof(ctx: GenericEndpointContext, email: string) {
  const handle = await challenges()
    .proven(await readChallengeCookie(ctx), "sign-up")
    .catch(() => null);
  if (!handle || handle.challenge.email !== email.trim().toLowerCase()) {
    throw new HttpError("Verify your email with a code first.", 403, "EMAIL_PROOF_REQUIRED");
  }
  return handle;
}

export async function consumeSignUpProof(ctx: GenericEndpointContext, email: string) {
  await challenges().consume(await signUpProof(ctx, email));
  expireCookie(ctx, cookieFor(ctx));
  (await requestAuth.get()).verifiedEmail = email.trim().toLowerCase();
}

async function currentSession(ctx: GenericEndpointContext) {
  const session = await getAuthoritativeSessionFromCtx(ctx);
  if (!session) {
    throw new HttpError("Sign in required", 401, "UNAUTHORIZED");
  }
  return session;
}

async function startSession(ctx: GenericEndpointContext, handle: ChallengeHandle, userId: string) {
  await challenges().consume(handle);
  expireCookie(ctx, cookieFor(ctx));
  const session = await ctx.context.internalAdapter.createSession(userId);
  const user = await ctx.context.internalAdapter.findUserById(userId);
  if (!session || !user) {
    throw new HttpError("Could not start the session.", 500, "SESSION_NOT_CREATED");
  }
  await setSessionCookie(ctx, { session, user });
  metric("auth.email_challenge", 1, { outcome: "signed_in" });
  return { status: "signed-in" as const };
}

async function decisionFor(handle: ChallengeHandle) {
  const account = await findChallengeAccount(handle.challenge.email);
  challengeAllowed(handle.challenge.purpose, account);
  const decision = account && !account.emailVerified ? ownershipDecision(account, await heldCredentials(account.id)) : ({ kind: "admit" } as const);
  return { account, decision };
}

async function finishSignIn(ctx: GenericEndpointContext, handle: ChallengeHandle) {
  const { account, decision } = await decisionFor(handle);
  if (!account) {
    const user = await ctx.context.internalAdapter.createUser(
      { email: handle.challenge.email, name: handle.challenge.name, emailVerified: true },
      { method: "email-otp" },
    );
    return startSession(ctx, handle, user.id);
  }
  if (decision.kind === "prove") {
    return { status: "proof-required" as const, methods: decision.methods, canDiscard: decision.canDiscard };
  }
  await markEmailVerified(account.id);
  return startSession(ctx, handle, account.id);
}

const code = z.string().trim().min(6).max(10);
const proof = { method: z.enum(["password", "authenticator", "discard"]), value: z.string().max(128).default("") };

/** Settles an unverified account's old credentials. */
async function settleOwnership(ctx: GenericEndpointContext, handle: ChallengeHandle, input: { method: "password" | "authenticator" | "discard"; value: string }) {
  const { account, decision } = await decisionFor(handle);
  if (!account || decision.kind !== "prove") {
    throw new HttpError("That code expired. Ask for a new one.", 400, "CHALLENGE_EXPIRED");
  }
  if (input.method === "discard") {
    if (!decision.canDiscard) {
      throw new HttpError("Enter the password your parent set.", 403, "PROOF_REQUIRED");
    }
    await discardUnprovenCredentials(account.id);
    return account;
  }
  if (!decision.methods.includes(input.method) || !(await proveCredential(account.id, input.method, input.value, ctx.context.secretConfig))) {
    throw new HttpError("That was not accepted. Try again.", 400, "INVALID_PROOF");
  }
  await markEmailVerified(account.id);
  return account;
}

export function emailChallengePlugin() {
  return {
    id: "email-challenge",
    endpoints: {
      startEmailChallenge: createAuthEndpoint(
        "/email-challenge/start",
        {
          method: "POST",
          body: z.object({
            email: z.string().max(320).default(""),
            purpose: z.enum(["sign-in", "sign-up", "reset", "verify"]),
            name: z.string().max(80).optional(),
            clientId: z.string().max(100).nullish(),
          }),
        },
        async (ctx) =>
          asAuthError(async () => {
            const { purpose, name, clientId } = ctx.body;
            const email = purpose === "verify" ? (await currentSession(ctx)).user.email : ctx.body.email;
            const app = clientId ? await findPublicClient(clientId).catch(() => null) : null;
            const started = await challenges().start({ email, purpose, name, appName: app?.title ?? APP_NAME });
            const cookie = cookieFor(ctx);
            await ctx.setSignedCookie(cookie.name, started.cookie, ctx.context.secret, cookie.attributes);
            metric("auth.email_challenge", 1, { outcome: "started", purpose });
            return ctx.json({ match: started.match, cooldown: started.cooldown });
          }),
      ),
      verifyEmailChallenge: createAuthEndpoint(
        "/email-challenge/verify",
        { method: "POST", body: z.object({ code, purpose: z.enum(["sign-in", "sign-up", "reset", "verify"]) }) },
        async (ctx) =>
          asAuthError(async () => {
            const { purpose } = ctx.body;
            const handle = await challenges().prove(await readChallengeCookie(ctx), purpose, ctx.body.code);
            if (purpose === "sign-in") {
              return ctx.json(await finishSignIn(ctx, handle));
            }
            if (purpose === "verify") {
              const session = await currentSession(ctx);
              if (session.user.email.toLowerCase() !== handle.challenge.email) {
                throw new HttpError("That code was not accepted.", 400, "INVALID_CODE");
              }
              await challenges().consume(handle);
              expireCookie(ctx, cookieFor(ctx));
              await markEmailVerified(session.user.id);
            }
            if (purpose === "reset") {
              const { decision } = await decisionFor(handle);
              if (decision.kind === "prove") {
                return ctx.json({ status: "proof-required", methods: decision.methods, canDiscard: decision.canDiscard });
              }
            }
            return ctx.json({ status: "verified" });
          }),
      ),
      pollEmailChallenge: createAuthEndpoint("/email-challenge/poll", { method: "POST" }, async (ctx) =>
        asAuthError(async () => {
          const handle = await challenges().claim(await readChallengeCookie(ctx));
          return ctx.json(handle ? await finishSignIn(ctx, handle) : { status: "pending" });
        }),
      ),
      proveEmailOwnership: createAuthEndpoint(
        "/email-challenge/ownership",
        { method: "POST", body: z.object({ ...proof, purpose: z.enum(["sign-in", "reset"]).default("sign-in") }) },
        async (ctx) =>
          asAuthError(async () => {
            const handle = await challenges().proven(await readChallengeCookie(ctx), ctx.body.purpose);
            const account = await settleOwnership(ctx, handle, ctx.body);
            return ctx.json(ctx.body.purpose === "reset" ? { status: "verified" } : await startSession(ctx, handle, account.id));
          }),
      ),
      resetPasswordWithChallenge: createAuthEndpoint(
        "/email-challenge/reset",
        { method: "POST", body: z.object({ password: z.string().min(12).max(128) }) },
        async (ctx) =>
          asAuthError(async () => {
            const handle = await challenges().proven(await readChallengeCookie(ctx), "reset");
            const { account, decision } = await decisionFor(handle);
            if (!account || decision.kind !== "admit") {
              throw new HttpError("Confirm your current sign-in details first.", 403, "PROOF_REQUIRED");
            }
            await challenges().consume(handle);
            expireCookie(ctx, cookieFor(ctx));
            await markEmailVerified(account.id);
            await resetPassword(account, ctx.body.password);
            metric("auth.password_reset", 1, { outcome: "done" });
            return ctx.json({ status: "reset" });
          }),
      ),
      answerEmailLink: createAuthEndpoint(
        "/email-link/answer",
        { method: "POST", body: z.object({ token: z.string().max(200), choice: z.number().int().nullable() }) },
        async (ctx) =>
          asAuthError(async () => {
            const approved = await challenges().answerLink(ctx.body.token, ctx.body.choice);
            metric("auth.email_link", 1, { outcome: approved ? "approved" : "denied" });
            return ctx.json({ approved });
          }),
      ),
    },
    rateLimit: [
      { pathMatcher: (path: string) => path === "/email-challenge/poll", window: 60, max: 60 },
      { pathMatcher: (path: string) => path.startsWith("/email-challenge/") || path === "/email-link/answer", window: 60, max: 20 },
    ],
  };
}
