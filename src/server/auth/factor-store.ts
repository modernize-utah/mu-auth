import "server-only";
import { changeFactors, factorsNeedSync, normalizeFactors, settingsFromFlags, type AuthFactorSettings, type FactorCapabilities, type FactorFlags } from "@/lib/auth-factors";
import { getPrisma } from "@/server/db/client";

export async function factorCapabilities(userId: string): Promise<FactorCapabilities> {
  const [password, authenticator, passkey] = await Promise.all([
    getPrisma().account.findFirst({
      where: { userId, providerId: "credential", password: { not: null } },
      select: { id: true },
    }),
    getPrisma().twoFactor.findFirst({
      where: { userId, verified: true },
      select: { id: true },
    }),
    getPrisma().passkey.findFirst({
      where: { userId },
      select: { id: true },
    }),
  ]);
  return {
    hasPassword: Boolean(password),
    hasAuthenticator: Boolean(authenticator),
    hasPasskey: Boolean(passkey),
  };
}

export async function readFactorSettings(userId: string): Promise<(AuthFactorSettings & FactorFlags & { twoFactorEnabled: boolean }) | null> {
  const user = await getPrisma().user.findFirst({
    where: { id: userId },
    select: {
      factorEmailPassword: true,
      factorProvider: true,
      factorOtp: true,
      factorPasskey: true,
      factorEmailAuthenticator: true,
      secondFactor: true,
      twoFactorEnabled: true,
    },
  });
  if (!user) {
    return null;
  }
  return { ...user, ...settingsFromFlags(user) };
}

export async function findFactorFlagsByEmail(
  email: string,
): Promise<(FactorFlags & { id: string; email: string; parentUserId: string | null; allowOauth: boolean }) | null> {
  const user = await getPrisma().user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: {
      id: true,
      email: true,
      parentUserId: true,
      allowOauth: true,
      factorEmailPassword: true,
      factorProvider: true,
      factorOtp: true,
      factorPasskey: true,
      factorEmailAuthenticator: true,
      secondFactor: true,
    },
  });
  return user;
}

export async function saveFactorSettings(userId: string, input: { singleFactors: unknown; secondFactor: unknown }) {
  const capabilities = await factorCapabilities(userId);
  const change = changeFactors(input, capabilities);
  if (!change.ok) {
    return { ...change, capabilities };
  }
  await getPrisma().user.update({
    where: { id: userId },
    data: {
      factorEmailPassword: change.settings.singleFactors.includes("email-password"),
      factorProvider: change.settings.singleFactors.includes("provider"),
      factorOtp: change.settings.singleFactors.includes("otp"),
      factorPasskey: change.settings.singleFactors.includes("passkey"),
      factorEmailAuthenticator: change.settings.singleFactors.includes("email-authenticator"),
      secondFactor: change.settings.secondFactor,
      twoFactorEnabled: change.twoFactorEnabled,
    },
  });
  return { ok: true as const, settings: change.settings, capabilities };
}

/**
 * Drops stored factors the person can no longer use, such as a passkey factor after the last passkey is removed.
 */
export async function reconcileFactorSettings(userId: string) {
  const [stored, capabilities] = await Promise.all([readFactorSettings(userId), factorCapabilities(userId)]);
  if (!stored) {
    return;
  }
  const normalized = normalizeFactors(stored, capabilities);
  if (factorsNeedSync(stored, normalized, stored.twoFactorEnabled)) {
    await saveFactorSettings(userId, normalized);
  }
}
