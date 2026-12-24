import "server-only";
import { isAuthenticator, type Authenticator } from "@/lib/auth-providers";
import { getPrisma } from "@/server/db/client";

export async function readSessionAuthenticator(sessionId: string, userId: string): Promise<Authenticator | null> {
  const row = await getPrisma().session.findFirst({
    where: { id: sessionId, userId },
    select: { authenticator: true },
  });
  return row?.authenticator && isAuthenticator(row.authenticator) ? row.authenticator : null;
}

export async function saveSessionAuthenticator(sessionId: string, userId: string, authenticator: Authenticator) {
  await getPrisma().session.updateMany({
    where: { id: sessionId, userId },
    data: { authenticator },
  });
}

export async function readIdentity(userId: string) {
  return getPrisma().user.findFirst({
    where: { id: userId },
    select: { name: true, email: true },
  });
}
