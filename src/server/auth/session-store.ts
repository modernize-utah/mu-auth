import "server-only";
import { isAuthenticator } from "@/lib/auth-providers";
import { parseAmr } from "@/lib/auth-strength";
import { getPrisma } from "@/server/db/client";

/** Reads how the server authenticated this browser session. */
export async function readSessionAuth(sessionId: string, userId: string) {
  const row = await getPrisma().session.findFirst({
    where: { id: sessionId, userId },
    select: { authenticator: true, amr: true, authTime: true },
  });
  if (!row) {
    return null;
  }
  return {
    authenticator: row.authenticator && isAuthenticator(row.authenticator) ? row.authenticator : null,
    amr: parseAmr(row.amr),
    authTime: row.authTime,
  };
}

export async function readIdentity(userId: string) {
  return getPrisma().user.findFirst({
    where: { id: userId },
    select: { name: true, email: true, emailVerified: true, parentUserId: true, allowOauth: true, factorPasskey: true, _count: { select: { passkeys: true } } },
  });
}
