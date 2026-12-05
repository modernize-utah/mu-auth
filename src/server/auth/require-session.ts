import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import type { Actor } from "@/server/auth/actor";
import { actorFromSessionClaims } from "@/server/auth/session-actor";
import { confirmMembership, findTenantIdForUser } from "@/server/db/records";

export async function requireSessionActor(): Promise<Actor | Response> {
  const current = getAuth();
  if (!current) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const session = await current.api.getSession({ headers: await headers() });
  const userId = session?.user.id ?? null;
  const storedTenantId = session?.session.activeTenantId;
  let tenantId = typeof storedTenantId === "string" ? storedTenantId : null;
  if (userId && tenantId && !(await confirmMembership(userId, tenantId))) {
    tenantId = await findTenantIdForUser(userId);
  }
  const resolved = await actorFromSessionClaims(
    {
      userId,
      tenantId,
    },
    confirmMembership,
  );
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: resolved.status });
  }
  return resolved.actor;
}
