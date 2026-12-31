import "server-only";
import { APIError, createAuthEndpoint, createAuthMiddleware } from "better-auth/api";
import { deleteSessionCookie, setSessionCookie } from "better-auth/cookies";
import * as z from "zod";
import { restrictedChildMayUseEmailCode, restrictedChildMustUseChildSignIn } from "@/server/auth/child-accounts";
import { findChildSignInFlagsByEmail, readChildSignInFlags, signInChildAccount } from "@/server/auth/child-runtime";
import { HttpError } from "@/server/http/errors";

const CHILD_SIGN_IN_REQUIRED = "This child account signs in with the parent email, username, and password.";

type ChildHookContext = {
  path?: string;
  body?: unknown;
  context: {
    newSession: { user: { id: string }; session: { token: string } } | null;
    setNewSession?: (session: null) => void;
    internalAdapter: {
      deleteSession: (token: string) => Promise<unknown>;
      createSession: (userId: string) => Promise<{ token: string } | null>;
      findUserById: (userId: string) => Promise<{ id: string; email: string; name: string } | null>;
    };
  };
  json: (body: unknown) => unknown;
};

function emailFromBody(body: unknown) {
  if (!body || typeof body !== "object" || !("email" in body) || typeof body.email !== "string") {
    return "";
  }
  return body.email;
}

function isEmailCodePath(path: string) {
  return path === "/sign-in/email-otp" || path === "/email-otp/send-verification-otp" || path.startsWith("/email-challenge/");
}

async function rejectRestrictedEmail(email: string, path: string) {
  if (!email) {
    return;
  }
  const found = await findChildSignInFlagsByEmail(email);
  if (found && restrictedChildMustUseChildSignIn(found) && !(isEmailCodePath(path) && restrictedChildMayUseEmailCode(found))) {
    throw APIError.from("FORBIDDEN", { message: CHILD_SIGN_IN_REQUIRED, code: "CHILD_SIGN_IN_REQUIRED" });
  }
}

async function dropRestrictedSession(ctx: ChildHookContext) {
  const created = ctx.context.newSession;
  if (!created) {
    return;
  }
  const flags = await readChildSignInFlags(created.user.id);
  if (!flags || !restrictedChildMustUseChildSignIn(flags)) {
    return;
  }
  if (isEmailCodePath(ctx.path ?? "") && restrictedChildMayUseEmailCode(flags)) {
    return;
  }
  deleteSessionCookie(ctx as never, true);
  await ctx.context.internalAdapter.deleteSession(created.session.token);
  ctx.context.setNewSession?.(null);
  throw APIError.from("FORBIDDEN", { message: CHILD_SIGN_IN_REQUIRED, code: "CHILD_SIGN_IN_REQUIRED" });
}

export function childAccountsPlugin() {
  return {
    id: "child-accounts",
    endpoints: {
      signInChild: createAuthEndpoint(
        "/sign-in/child",
        {
          method: "POST",
          body: z.object({
            parentAccountEmail: z.string(),
            username: z.string(),
            password: z.string(),
          }),
        },
        async (ctx) => {
          try {
            const signedIn = await signInChildAccount(ctx.body);
            const session = await ctx.context.internalAdapter.createSession(signedIn.userId);
            const user = await ctx.context.internalAdapter.findUserById(signedIn.userId);
            if (!session || !user) {
              throw APIError.from("INTERNAL_SERVER_ERROR", {
                message: "Could not start the session.",
                code: "SESSION_NOT_CREATED",
              });
            }
            await setSessionCookie(ctx as never, { session: session as never, user: user as never });
            return ctx.json({ status: true });
          } catch (error) {
            if (error instanceof HttpError) {
              throw APIError.from(error.status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST", {
                message: error.message,
                code: error.code ?? "CHILD_SIGN_IN_REJECTED",
              });
            }
            throw error;
          }
        },
      ),
    },
    hooks: {
      before: [
        {
          matcher(ctx: { path?: string }) {
            const path = ctx.path ?? "";
            return (
              path === "/sign-in/email" ||
              path === "/sign-in/email-otp" ||
              path === "/email-otp/send-verification-otp" ||
              path === "/sign-in/email-authenticator"
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            await rejectRestrictedEmail(emailFromBody(ctx.body), ctx.path ?? "");
          }),
        },
      ],
      after: [
        {
          matcher(ctx: { path?: string }) {
            const path = ctx.path ?? "";
            return (
              path === "/sign-in/email" ||
              path === "/sign-in/email-otp" ||
              path === "/sign-in/email-authenticator" ||
              path === "/passkey/verify-authentication" ||
              path.startsWith("/callback/") ||
              path.startsWith("/email-challenge/")
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            await dropRestrictedSession(ctx as unknown as ChildHookContext);
          }),
        },
      ],
    },
  };
}
