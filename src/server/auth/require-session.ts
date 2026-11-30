import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import type { Actor } from "@/server/auth/actor";
import { actorFromSessionClaims } from "@/server/auth/session-actor";
import { confirmMembership } from "@/server/db/records";

export async function requireSessionActor(): Promise<Actor | Response> {
  const current = getAuth();
  if (!current) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const session = await current.api.getSession({ headers: await headers() });
  const tenantId = session?.session.activeTenantId;
  const resolved = await actorFromSessionClaims(
    {
      userId: session?.user.id ?? null,
      tenantId: typeof tenantId === "string" ? tenantId : null,
    },
    confirmMembership,
  );
  if (!resolved.ok) {
    return Response.json({ error: resolved.error }, { status: resolved.status });
  }
  return resolved.actor;
}
