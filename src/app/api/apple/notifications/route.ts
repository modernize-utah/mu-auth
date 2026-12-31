import { metric } from "@vercel/functions";
import { readAppleEvent } from "@/server/auth/apple";
import { getPrisma, hasDatabase } from "@/server/db/client";
import { handleAppleEvent } from "@/server/privacy/privacy-tasks";
import { revokeAllPortalSessions } from "@/server/sessions/portal-sessions";

export async function POST(request: Request) {
  const audience = process.env.APPLE_CLIENT_ID;
  if (!audience || !hasDatabase()) {
    return new Response(null, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { payload?: unknown } | null;
  if (typeof body?.payload !== "string") {
    return new Response(null, { status: 400 });
  }
  const event = await readAppleEvent(body.payload, audience);
  if (!event) {
    return new Response(null, { status: 400 });
  }
  if (event !== "ignored") {
    const prisma = getPrisma();
    await handleAppleEvent(event, {
      async findUser(sub) {
        const row = await prisma.account.findFirst({ where: { providerId: "apple", accountId: sub }, select: { userId: true } });
        return row?.userId ?? null;
      },
      async endAppleSessions(userId) {
        await prisma.session.deleteMany({ where: { userId, authenticator: "apple" } });
        await revokeAllPortalSessions(userId, "apple");
      },
      async forgetApple(userId, sub, removeConnection) {
        const where = { userId, providerId: "apple", accountId: sub };
        if (removeConnection) {
          await prisma.account.deleteMany({ where });
        } else {
          await prisma.account.updateMany({ where, data: { accessToken: null, refreshToken: null, idToken: null } });
        }
      },
      async setRelayDisabled(userId, disabled) {
        await prisma.user.updateMany({ where: { id: userId }, data: { emailRelayDisabled: disabled } });
      },
    });
    metric("auth.apple_event", 1, { type: event.type });
  }
  return new Response(null, { status: 200 });
}
