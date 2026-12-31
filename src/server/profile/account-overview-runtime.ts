import "server-only";
import { headers } from "next/headers";
import { configuredSocialProviders, providerConnectionLabel, visibleSocialProviders } from "@/lib/auth-providers";
import { isRecentSignIn } from "@/lib/auth-strength";
import type { AccountOverview } from "@/lib/bff-types";
import { isPlaceholderEmail } from "@/lib/identity";
import { getAuth } from "@/server/auth/auth";
import { restrictedChildMustUseChildSignIn } from "@/server/auth/child-accounts";
import { storePassword } from "@/server/auth/identity-store";
import { changePasswordForUser } from "@/server/auth/password-check-runtime";
import { readSessionAuth } from "@/server/auth/session-store";
import { getPrisma } from "@/server/db/client";
import { withScope } from "@/server/db/scoped";
import { createDeletionConfirmation, planDeletion } from "@/server/privacy/data-deletion";
import { createDeletionStore, tenantsUsedBy } from "@/server/privacy/deletion-store";
import { appleRevocationTasks, enqueuePrivacyTasks, runPrivacyTasksSoon, webhookTasks } from "@/server/privacy/task-runtime";
import type { AccountActionStore } from "@/server/profile/account-overview";
import { personalTenantSlug } from "@/server/tenancy/tenant-id";

/** Reads the browser session from the database, ignoring the cookie cache. */
export async function readLiveSession() {
  const current = getAuth();
  const session = current ? await current.api.getSession({ headers: await headers(), query: { disableCookieCache: true } }) : null;
  if (!session) {
    return null;
  }
  const auth = await readSessionAuth(session.session.id, session.user.id);
  return auth ? { userId: session.user.id, email: session.user.email, authTime: auth.authTime, authenticator: auth.authenticator } : null;
}

function loadUser(userId: string) {
  return getPrisma().user.findFirst({
    where: { id: userId },
    include: {
      accounts: { select: { id: true, providerId: true, password: true }, orderBy: { createdAt: "asc" } },
      children: { select: { id: true, name: true }, orderBy: { createdAt: "asc" } },
      _count: { select: { passkeys: true } },
    },
  });
}

type LoadedUser = NonNullable<Awaited<ReturnType<typeof loadUser>>>;

const socialOf = (user: LoadedUser) => user.accounts.filter((item) => item.providerId !== "credential").map(({ id, providerId }) => ({ id, providerId }));
const hasPassword = (user: LoadedUser) => user.accounts.some((item) => item.providerId === "credential" && item.password);

async function named(ids: string[]) {
  const rows = await Promise.all(ids.map((tenantId) => withScope({ type: "tenant", tenantId }, (db) => db.tenant.findFirst())));
  return rows.flatMap((row) => (row ? [{ id: row.id, name: row.name, slug: row.slug }] : []));
}

export async function getAccountOverview(userId: string, authTime: Date | null): Promise<AccountOverview | null> {
  const user = await loadUser(userId);
  if (!user) {
    return null;
  }
  const target = await createDeletionStore().findByUserId(userId);
  const [apps, owned] = await Promise.all([named(await tenantsUsedBy(userId)), named(target ? planDeletion(target).deleteTenantIds : [])]);
  const providers = socialOf(user);
  const restrictedChild = restrictedChildMustUseChildSignIn(user);
  const strip = ({ id, name }: { id: string; name: string }) => ({ id, name });
  return {
    email: user.email,
    name: user.name,
    needsVerification: !user.emailVerified && !isPlaceholderEmail(user.email),
    relayDisabled: user.emailRelayDisabled,
    isChild: Boolean(user.parentUserId),
    restrictedChild,
    recentSignIn: isRecentSignIn(authTime),
    hasPassword: hasPassword(user),
    providers: providers.map((item) => ({ ...item, label: providerConnectionLabel(item.providerId) })),
    availableProviders: visibleSocialProviders(configuredSocialProviders(), { hideSocialLogin: restrictedChild })
      .filter((item) => !providers.some((held) => held.providerId === item.provider))
      .map(({ provider, label }) => ({ provider, label })),
    apps: apps.map(strip),
    children: user.children,
    ownedApps: owned.filter((item) => item.slug !== personalTenantSlug(userId)).map(strip),
  };
}

export const accountActionStore: AccountActionStore = {
  async load(userId) {
    const user = await loadUser(userId);
    return user
      ? { ...user, providers: socialOf(user), hasPassword: hasPassword(user), hasPasskey: user._count.passkeys > 0, childIds: user.children.map((child) => child.id) }
      : null;
  },
  async disconnectProvider(userId, id) {
    await enqueuePrivacyTasks(await appleRevocationTasks(userId, id));
    await getPrisma().account.deleteMany({ where: { id, userId, providerId: { not: "credential" } } });
    runPrivacyTasksSoon(true);
  },
  async disconnectApp(userId, tenantId) {
    if (!(await tenantsUsedBy(userId)).includes(tenantId)) {
      return false;
    }
    await enqueuePrivacyTasks(await webhookTasks(tenantId, userId, "account.disconnected"));
    await withScope({ type: "tenant", tenantId }, async (db) => {
      await db.portalSession.deleteMany({ where: { userId } });
      await db.accountGrant.deleteMany({ where: { userId } });
    });
    runPrivacyTasksSoon(true);
    return true;
  },
  setPassword: storePassword,
  changePassword: (userId, currentPassword, newPassword) => changePasswordForUser(userId, { currentPassword, newPassword }),
  async deleteIdentity(userId) {
    const store = createDeletionStore();
    const target = await store.findByUserId(userId);
    if (target) {
      await store.deleteIdentity(planDeletion(target));
    }
    return createDeletionConfirmation(process.env.BETTER_AUTH_SECRET ?? "");
  },
};

/** Removes an unused identity that Apple created with a hidden address, so that Apple ID can be connected elsewhere. */
export async function releaseUnusedAppleIdentity(userId: string) {
  const prisma = getPrisma();
  const user = await loadUser(userId);
  if (!user || user.parentUserId || user.children.length > 0 || user._count.passkeys > 0) return;
  if (user.accounts.length !== 1 || user.accounts[0]?.providerId !== "apple") return;
  if (Date.now() - user.createdAt.getTime() > 60 * 60 * 1000) return;
  if ((await tenantsUsedBy(userId)).length > 0) return;
  const store = createDeletionStore();
  const target = await store.findByUserId(userId);
  if (!target || target.memberships.length > 1) return;
  const [home] = await named(target.memberships.map((item) => item.tenantId));
  if (home && home.slug !== personalTenantSlug(userId)) return;
  // Keep the Apple grant alive: the person is about to connect the same Apple ID.
  await prisma.account.deleteMany({ where: { userId } });
  await store.deleteIdentity(planDeletion(target));
}
