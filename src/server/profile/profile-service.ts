import "server-only";
import { normalizeFactors, settingsFromFlags } from "@/lib/auth-factors";
import { providerConnectionLabel } from "@/lib/auth-providers";
import type { ProfileResponse } from "@/lib/bff-types";
import { factorCapabilities } from "@/server/auth/factor-store";
import { getPrisma } from "@/server/db/client";

export async function getProfile(userId: string, authenticator: string | null): Promise<ProfileResponse> {
  const prisma = getPrisma();
  const [user, connections, passkeys, capabilities] = await Promise.all([
    prisma.user.findFirst({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        image: true,
        factorEmailPassword: true,
        factorProvider: true,
        factorOtp: true,
        factorPasskey: true,
        factorEmailAuthenticator: true,
        secondFactor: true,
      },
    }),
    prisma.account.findMany({
      where: { userId },
      select: { providerId: true, createdAt: true },
    }),
    prisma.passkey.findMany({
      where: { userId },
      select: { id: true, name: true, deviceType: true, backedUp: true, createdAt: true, aaguid: true },
      orderBy: { createdAt: "asc" },
    }),
    factorCapabilities(userId),
  ]);
  const factors = user ? normalizeFactors(settingsFromFlags(user), capabilities) : null;
  return {
    user: user ? { id: user.id, name: user.name, email: user.email, username: user.username, image: user.image } : null,
    twoFactorEnabled: factors?.secondFactor === "authenticator",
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
    authenticator,
    connections: connections.map((connection) => ({
      providerId: connection.providerId,
      label: providerConnectionLabel(connection.providerId),
      createdAt: connection.createdAt.toISOString(),
    })),
  };
}
