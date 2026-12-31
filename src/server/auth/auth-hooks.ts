import "server-only";
import type { GenericEndpointContext } from "@better-auth/core";
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx, getOAuthState } from "better-auth/api";
import { trustedOAuthProviderIds } from "@/lib/auth-providers";
import { APPLE_PLACEHOLDER_NAME } from "@/lib/identity";
import {
  callbackState,
  isExplicitLinkState,
  mayReplaceSession,
  providerAdmission,
  requireRecentSignIn,
  retainedProviderTokens,
  sessionAuthRecord,
} from "@/server/auth/auth-policy";
import { consumeSignUpProof } from "@/server/auth/challenge-plugin";
import { challengeStore } from "@/server/auth/challenge-store";
import { restrictedChildMustUseChildSignIn } from "@/server/auth/child-accounts";
import { asAuthError, requestAuth } from "@/server/auth/request-auth";
import { getPrisma } from "@/server/db/client";
import { ensurePersonalTenant, findTenantIdForUser } from "@/server/db/records";

const NEEDS_RECENT_SIGN_IN = new Set(["/link-social", "/passkey/generate-register-options", "/passkey/verify-registration"]);

export async function storedSessionAuth(sessionId: string) {
  return getPrisma().session.findFirst({ where: { id: sessionId }, select: { authenticator: true, amr: true, authTime: true } });
}

export const rejectUsernameAuth = createAuthMiddleware(async (ctx) => {
  const path = ctx.path ?? "";
  const body = ctx.body;
  if (path === "/sign-in/username") {
    throw APIError.from("NOT_FOUND", {
      code: "USERNAME_SIGN_IN_DISABLED",
      message: "Username sign-in is not available",
    });
  }
  if (path === "/unlink-account") {
    throw APIError.from("FORBIDDEN", { code: "USE_ACCOUNT_SETTINGS", message: "Disconnect providers from your account settings." });
  }
  if (path === "/sign-up/email") {
    if (body?.username) {
      throw APIError.from("BAD_REQUEST", {
        code: "USERNAME_SIGN_UP_DISABLED",
        message: "Sign-up does not accept a username",
      });
    }
    const password = typeof body?.password === "string" ? body.password : "";
    if (password.length < 12 || password.length > 128) {
      throw APIError.from("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "A password must be 12 to 128 characters." });
    }
    await asAuthError(() => consumeSignUpProof(ctx, String(body?.email ?? "")));
  }
  if (NEEDS_RECENT_SIGN_IN.has(path)) {
    const session = await getAuthoritativeSessionFromCtx(ctx);
    if (session) {
      const auth = await storedSessionAuth(session.session.id);
      await asAuthError(async () => requireRecentSignIn(auth?.authTime));
      const user = await getPrisma().user.findFirst({ where: { id: session.user.id }, select: { parentUserId: true, allowOauth: true } });
      if (user && restrictedChildMustUseChildSignIn(user)) {
        throw APIError.from("FORBIDDEN", { code: "CHILD_SIGN_IN_REQUIRED", message: "This child account uses child sign-in." });
      }
    }
  }
});

/** Providers with unverified emails may be connected only by someone who is already signed in. */
export async function trustedProvidersFor(request?: Request) {
  const state = callbackState(request);
  if (!state) {
    return [];
  }
  return isExplicitLinkState(await challengeStore.read(`auth-state:${state}`)) ? trustedOAuthProviderIds() : [];
}

export async function validateProviderUser({
  user,
  source,
}: {
  user: { id?: string; email?: string };
  source: { action: string; oauth?: { providerId: string } };
}) {
  const providerId = source.oauth?.providerId;
  if (!providerId || source.action === "create-user" || !user.id) {
    return;
  }
  const state = await getOAuthState();
  const account = await getPrisma().user.findFirst({
    where: { id: user.id },
    select: { email: true, parentUserId: true, allowOauth: true, factorProvider: true },
  });
  return providerAdmission({ providerId, providerEmail: user.email, explicitLink: Boolean(state?.link), account });
}

type HookContext = GenericEndpointContext | null | undefined;

export const tenantDatabaseHooks = {
  user: {
    create: {
      before: async <T extends { email: string; name: string }>(user: T, ctx?: HookContext) => {
        if (ctx?.path === "/sign-up/email") {
          const { verifiedEmail } = await requestAuth.get();
          if (verifiedEmail !== user.email.toLowerCase()) {
            return false as const;
          }
          return { data: { ...user, emailVerified: true } };
        }
        if (ctx?.params?.id === "apple" && !user.name?.trim()) {
          return { data: { ...user, name: APPLE_PLACEHOLDER_NAME } };
        }
        return { data: user };
      },
      after: async (user: { id: string; email: string; name: string }) => {
        await ensurePersonalTenant({ id: user.id, email: user.email, name: user.name });
      },
    },
  },
  account: {
    create: {
      before: async <T extends { providerId: string }>(account: T) => ({ data: retainedProviderTokens(account) }),
    },
    update: {
      before: async <T extends { providerId?: string }>(account: T) => ({ data: retainedProviderTokens(account) }),
    },
  },
  session: {
    create: {
      before: async <T extends { userId: string }>(session: T, ctx?: HookContext) => {
        const tenantId =
          (await findTenantIdForUser(session.userId)) ??
          (await ensurePersonalTenant({
            id: session.userId,
            email: `${session.userId}@users.local`,
            name: "Workspace",
          }));
        const path = ctx?.path ?? "";
        const current = mayReplaceSession(path) ? ctx?.context.session?.session : null;
        const auth = sessionAuthRecord({
          path,
          providerId: ctx?.params?.id,
          prepared: ctx ? (await requestAuth.get()).session : null,
          previous:
            current && current.userId === session.userId
              ? { authenticator: current.authenticator ?? null, amr: current.amr ?? null, authTime: current.authTime ? new Date(current.authTime) : null }
              : null,
        });
        return { data: { ...session, activeTenantId: tenantId, ...auth } };
      },
    },
  },
};
