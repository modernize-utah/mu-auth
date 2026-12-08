import { headers } from "next/headers";
import { providerConnectionLabel } from "@/lib/providers";
import { getAuth } from "@/lib/auth";
import { getPrisma, hasDatabase } from "@/server/db/client";

export async function GET() {
  const current = getAuth();
  if (!current || !hasDatabase()) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    return Response.json({ error: "Sign in required" }, { status: 401 });
  }
  const [user, connections, passkeys] = await Promise.all([
    getPrisma().user.findFirst({
      where: { id: session.user.id },
      select: { id: true, name: true, email: true, username: true, image: true, twoFactorEnabled: true },
    }),
    getPrisma().account.findMany({
      where: { userId: session.user.id },
      select: { providerId: true, accountId: true, createdAt: true },
    }),
    getPrisma().passkey.findMany({
      where: { userId: session.user.id },
      select: { id: true, name: true, deviceType: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return Response.json({
    user: user ? { id: user.id, name: user.name, email: user.email, username: user.username, image: user.image } : null,
    twoFactorEnabled: user?.twoFactorEnabled ?? false,
    passkeys: passkeys.map((passkey) => ({
      id: passkey.id,
      name: passkey.name,
      deviceType: passkey.deviceType,
      createdAt: passkey.createdAt?.toISOString() ?? null,
    })),
    authenticator: session.session.authenticator ?? null,
    connections: connections.map((connection) => ({
      providerId: connection.providerId,
      label: providerConnectionLabel(connection.providerId),
      createdAt: connection.createdAt.toISOString(),
    })),
  });
}
