import { headers } from "next/headers";
import { normalizeFactors, settingsFromFlags } from "@/lib/auth-factors";
import { providerConnectionLabel } from "@/lib/providers";
import { getAuth } from "@/lib/auth";
import { factorCapabilities, saveFactorSettings } from "@/server/auth/factor-store";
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
  const [user, connections, passkeys, capabilities] = await Promise.all([
    getPrisma().user.findFirst({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        image: true,
        twoFactorEnabled: true,
        factorEmailPassword: true,
        factorProvider: true,
        factorOtp: true,
        factorPasskey: true,
        factorEmailAuthenticator: true,
        secondFactor: true,
      },
    }),
    getPrisma().account.findMany({
      where: { userId: session.user.id },
      select: { providerId: true, accountId: true, createdAt: true },
    }),
    getPrisma().passkey.findMany({
      where: { userId: session.user.id },
      select: { id: true, name: true, deviceType: true, backedUp: true, createdAt: true, aaguid: true },
      orderBy: { createdAt: "asc" },
    }),
    factorCapabilities(session.user.id),
  ]);
  let factors = user ? normalizeFactors(settingsFromFlags(user), capabilities) : null;
  if (user && factors) {
    const stored = settingsFromFlags(user);
    const changed =
      stored.secondFactor !== factors.secondFactor ||
      stored.singleFactors.join() !== factors.singleFactors.join() ||
      (user.twoFactorEnabled && factors.secondFactor !== "authenticator");
    if (changed) {
      const saved = await saveFactorSettings(user.id, factors);
      if (saved.ok) {
        factors = saved.settings;
      }
    }
  }
  return Response.json({
    user: user ? { id: user.id, name: user.name, email: user.email, username: user.username, image: user.image } : null,
    twoFactorEnabled: user ? factors?.secondFactor === "authenticator" : false,
    factors,
    factorCapabilities: capabilities,
    passkeys: passkeys.map((passkey) => ({
      id: passkey.id,
      name: passkey.name,
      deviceType: passkey.deviceType,
      backedUp: passkey.backedUp,
      aaguid: passkey.aaguid,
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
