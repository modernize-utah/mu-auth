import "server-only";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import { hashPassword, symmetricDecrypt, verifyPassword } from "better-auth/crypto";
import { APP_NAME } from "@/lib/brand";
import { guardedAttempt } from "@/server/auth/attempts";
import { attemptStore, challengeStore } from "@/server/auth/challenge-store";
import { createChallengeService, type ChallengeAccount, type ProofMethod } from "@/server/auth/email-challenge";
import { reconcileFactorSettings } from "@/server/auth/factor-store";
import { sendAuthEmail } from "@/server/auth/mailer";
import { getPrisma } from "@/server/db/client";
import { createId } from "@/server/db/scoped";
import { oauthIssuer } from "@/server/oauth/runtime";
import { appleRevocationTasks, enqueuePrivacyTasks, runPrivacyTasksSoon } from "@/server/privacy/task-runtime";
import { revokeAllPortalSessions } from "@/server/sessions/portal-sessions";

export async function findChallengeAccount(email: string): Promise<ChallengeAccount | null> {
  return getPrisma().user.findFirst({
    where: { email: email.toLowerCase() },
    select: { id: true, email: true, emailVerified: true, parentUserId: true, allowOauth: true, factorOtp: true, factorEmailPassword: true },
  });
}

export function challenges() {
  return createChallengeService({
    store: challengeStore,
    attempts: attemptStore,
    secret: process.env.BETTER_AUTH_SECRET ?? "",
    baseUrl: oauthIssuer(),
    findAccount: findChallengeAccount,
    sendEmail: sendAuthEmail,
  });
}

export async function totpMatches(key: Parameters<typeof symmetricDecrypt>[0]["key"], stored: string, code: string) {
  let secret: string | Uint8Array = await symmetricDecrypt({ key, data: stored });
  if (secret.startsWith("base32:")) {
    secret = base32.decode(secret.slice("base32:".length).toUpperCase());
  }
  return createOTP(secret, { digits: 6, period: 30 }).verify(code);
}

async function passwordHash(userId: string) {
  const row = await getPrisma().account.findFirst({ where: { userId, providerId: "credential", password: { not: null } }, select: { password: true } });
  return row?.password ?? null;
}

export async function heldCredentials(userId: string) {
  const prisma = getPrisma();
  const [password, authenticator, providers, passkeys] = await Promise.all([
    passwordHash(userId),
    prisma.twoFactor.count({ where: { userId, verified: true } }),
    prisma.account.count({ where: { userId, providerId: { not: "credential" } } }),
    prisma.passkey.count({ where: { userId } }),
  ]);
  return { password: Boolean(password), authenticator: authenticator > 0, other: providers + passkeys > 0 };
}

export function proveCredential(userId: string, method: ProofMethod, value: string, key: Parameters<typeof totpMatches>[0]) {
  return guardedAttempt(attemptStore, `proof:${method}:${userId}`, async () => {
    if (method === "password") {
      const hash = await passwordHash(userId);
      return hash ? verifyPassword({ hash, password: value }) : false;
    }
    const row = await getPrisma().twoFactor.findFirst({ where: { userId, verified: true }, select: { secret: true } });
    return row ? totpMatches(key, row.secret, value.trim()) : false;
  });
}

export async function endAllSessions(userId: string) {
  await getPrisma().session.deleteMany({ where: { userId } });
  await revokeAllPortalSessions(userId);
}

export async function markEmailVerified(userId: string) {
  await getPrisma().user.updateMany({ where: { id: userId }, data: { emailVerified: true } });
}

/** Removes everything set up before the owner of the address proved control. */
export async function discardUnprovenCredentials(userId: string) {
  const prisma = getPrisma();
  await enqueuePrivacyTasks(await appleRevocationTasks(userId));
  await endAllSessions(userId);
  await prisma.$transaction([
    prisma.account.deleteMany({ where: { userId } }),
    prisma.passkey.deleteMany({ where: { userId } }),
    prisma.twoFactor.deleteMany({ where: { userId } }),
    prisma.user.updateMany({
      where: { id: userId },
      data: {
        emailVerified: true,
        twoFactorEnabled: false,
        secondFactor: null,
        pincodeHash: null,
        pincodeFailedCount: 0,
        pincodeLockedUntil: null,
        factorEmailPassword: false,
        factorPasskey: false,
        factorEmailAuthenticator: false,
        factorOtp: true,
      },
    }),
  ]);
  runPrivacyTasksSoon(true);
}

export async function storePassword(userId: string, password: string) {
  const prisma = getPrisma();
  const hash = await hashPassword(password);
  const updated = await prisma.account.updateMany({ where: { userId, providerId: "credential" }, data: { password: hash } });
  if (updated.count === 0) {
    await prisma.account.create({ data: { id: createId("account"), accountId: userId, providerId: "credential", userId, password: hash } });
  }
  await prisma.user.updateMany({ where: { id: userId }, data: { factorEmailPassword: true } });
  await reconcileFactorSettings(userId);
}

export async function resetPassword(account: { id: string; email: string }, password: string) {
  await storePassword(account.id, password);
  await endAllSessions(account.id);
  await attemptStore.reset(`check-password:${account.id}`);
  await sendAuthEmail({
    to: account.email,
    subject: `Your ${APP_NAME} password was changed`,
    text: `The password for your ${APP_NAME} account was reset and every session was signed out. If this was not you, reset your password again at ${oauthIssuer()}/sign-in.`,
  }).catch(() => undefined);
}
