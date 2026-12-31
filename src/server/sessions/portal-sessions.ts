import "server-only";
import { withScope } from "@/server/db/scoped";

async function readAccountTitle(accountId: string): Promise<string | null> {
  return withScope({ type: "tenant", tenantId: accountId }, async (db) => {
    const tenant = await db.tenant.findFirst();
    return tenant?.name ?? null;
  });
}

export async function listPortalSessions(userId: string) {
  return withScope({ type: "user", userId }, async (db) => {
    const sessions = await db.portalSession.findMany({ where: { userId } });
    return sessions.map((session) => ({
      id: session.id,
      accountId: session.tenantId,
      userId: session.userId ?? userId,
      authenticator: session.authenticator ?? "",
      createdAt: session.createdAt.toISOString(),
      expiresAt: (session.expiresAt ?? session.createdAt).toISOString(),
      revokedAt: session.revokedAt ? session.revokedAt.toISOString() : null,
    }));
  });
}

export async function revokePortalSession(userId: string, sessionId: string) {
  await withScope({ type: "user", userId }, async (db) => {
    await db.portalSession.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() },
    });
  });
}

export async function listPortalSessionsWithTitles(userId: string) {
  const sessions = await listPortalSessions(userId);
  const accountIds = [...new Set(sessions.map((session) => session.accountId))];
  const titles = new Map(
    await Promise.all(
      accountIds.map(async (accountId) => [accountId, (await readAccountTitle(accountId)) ?? accountId] as const),
    ),
  );
  return sessions.map((session) => ({ ...session, accountTitle: titles.get(session.accountId) ?? session.accountId }));
}

export async function revokeAllPortalSessions(userId: string, authenticator?: string) {
  await withScope({ type: "user", userId }, async (db) => {
    await db.portalSession.updateMany({
      where: { userId, revokedAt: null, ...(authenticator ? { authenticator } : {}) },
      data: { revokedAt: new Date() },
    });
  });
}
