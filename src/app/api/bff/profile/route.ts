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
  const [user, connections] = await Promise.all([
    getPrisma().user.findFirst({
      where: { id: session.user.id },
      select: { id: true, name: true, email: true, username: true, image: true },
    }),
    getPrisma().account.findMany({
      where: { userId: session.user.id },
      select: { providerId: true, accountId: true, createdAt: true },
    }),
  ]);
  return Response.json({
    user,
    authenticator: session.session.authenticator ?? null,
    connections: connections.map((connection) => ({
      providerId: connection.providerId,
      label: providerConnectionLabel(connection.providerId),
      createdAt: connection.createdAt.toISOString(),
    })),
  });
}
