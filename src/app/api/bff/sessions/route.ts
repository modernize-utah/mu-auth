import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
import { listPortalSessions, revokePortalSession } from "@/server/oauth/oauth-repository";

export async function GET() {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const [sessions, memberships] = await Promise.all([
    listPortalSessions(actor.userId),
    accounts.list(actor.userId),
  ]);
  const titles = new Map(memberships.map((account) => [account.id, account.title]));
  return Response.json({
    sessions: sessions
      .filter((session) => titles.has(session.accountId))
      .map((session) => ({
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
