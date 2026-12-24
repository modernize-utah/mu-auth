import "server-only";
import type { Actor } from "@/server/auth/actor";

export type SessionClaims = {
  userId: string | null;
  tenantId: string | null;
};

export type SessionActorResult =
  | { ok: true; actor: Actor }
  | { ok: false; status: 401 | 409; error: string };

export async function actorFromSessionClaims(
  claims: SessionClaims,
  confirmMembership: (userId: string, tenantId: string) => Promise<boolean>,
): Promise<SessionActorResult> {
  if (!claims.userId) {
    return { ok: false, status: 401, error: "unauthorized" };
  }
  if (!claims.tenantId) {
    return { ok: false, status: 409, error: "select a tenant" };
  }
  const member = await confirmMembership(claims.userId, claims.tenantId);
  if (!member) {
    return { ok: false, status: 409, error: "tenant is not provisioned" };
  }
  return {
    ok: true,
    actor: { tenantId: claims.tenantId, userId: claims.userId, method: "session" },
  };
}
