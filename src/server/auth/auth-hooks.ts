import "server-only";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { ensurePersonalTenant, findTenantIdForUser } from "@/server/db/records";

export const rejectUsernameAuth = createAuthMiddleware(async (ctx) => {
  if (ctx.path === "/sign-in/username") {
    throw APIError.from("NOT_FOUND", {
      code: "USERNAME_SIGN_IN_DISABLED",
      message: "Username sign-in is not available",
    });
  }
  const body = ctx.body;
  if (ctx.path === "/sign-up/email" && body && typeof body === "object" && "username" in body && body.username) {
    throw APIError.from("BAD_REQUEST", {
      code: "USERNAME_SIGN_UP_DISABLED",
      message: "Sign-up does not accept a username",
    });
  }
});

export const tenantDatabaseHooks = {
  user: {
    create: {
      after: async (user: { id: string; email: string; name: string }) => {
        await ensurePersonalTenant({ id: user.id, email: user.email, name: user.name });
      },
    },
  },
  session: {
    create: {
      before: async <T extends { userId: string }>(session: T) => {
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
};

export function otpSubject(type: string) {
  if (type === "sign-in") {
    return "Your sign-in code";
  }
  return type === "forget-password" ? "Your password reset code" : "Your verification code";
}
