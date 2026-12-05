import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
import { listPortalSessions, readAccountTitle, revokePortalSession } from "@/server/oauth/oauth-repository";

export async function GET() {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const sessions = await listPortalSessions(actor.userId);
  const titles = new Map<string, string>();
  for (const session of sessions) {
    if (titles.has(session.accountId)) {
      continue;
    }
    titles.set(session.accountId, (await readAccountTitle(session.accountId)) ?? session.accountId);
  }
  return Response.json({
    sessions: sessions.map((session) => ({
      ...session,
      accountTitle: titles.get(session.accountId) ?? session.accountId,
    })),
  });
}

export async function POST(request: Request) {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  if (!actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { sessionId?: string } | null;
  if (!body?.sessionId) {
    return Response.json({ error: "sessionId is required" }, { status: 400 });
  }
  await revokePortalSession(actor.userId, body.sessionId);
  return Response.json({ ok: true });
}
