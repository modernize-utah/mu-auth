import "server-only";
import { getPrisma } from "@/server/db/client";
import { withScope } from "@/server/db/scoped";
import { blobConfigured } from "@/server/files/blob-store";
import type { PrivacyTask } from "@/server/privacy/privacy-tasks";
import { appleRevocationTasks, enqueuePrivacyTasks, runPrivacyTasksSoon, webhookTasks } from "@/server/privacy/task-runtime";
import { planDeletion, type DeletionPlan, DeletionStore, UserDeletionTarget } from "@/server/privacy/data-deletion";
import { TenantScopeError } from "@/server/tenancy/errors";

async function membershipsFor(userId: string): Promise<UserDeletionTarget["memberships"]> {
  const own = await withScope({ type: "user", userId }, async (db) => db.membership.findMany({}));
  const memberships: UserDeletionTarget["memberships"] = [];
  for (const membership of own) {
    if (!membership.tenantId) {
      continue;
    }
    const members = await withScope({ type: "tenant", tenantId: membership.tenantId }, async (db) =>
      db.membership.findMany({}),
    );
    memberships.push({
      tenantId: membership.tenantId,
      role: membership.role ?? "member",
      memberCount: members.length,
    });
  }
  return memberships;
}

async function targetFor(userId: string, email: string): Promise<UserDeletionTarget | null> {
  try {
    return { userId, email, memberships: await membershipsFor(userId) };
  } catch (error) {
    if (error instanceof TenantScopeError) {
      return null;
    }
    throw error;
  }
}

export async function tenantsUsedBy(userId: string): Promise<string[]> {
  return withScope({ type: "user", userId }, async (db) => {
    const grants = await db.accountGrant.findMany({});
    const sessions = await db.portalSession.findMany({});
    return [...new Set([...grants, ...sessions].map((row) => row.tenantId))];
  });
}

export function createDeletionStore(): DeletionStore {
  const prisma = getPrisma();
  return {
    async findByFacebookAccount(accountId) {
      const account = await prisma.account.findFirst({
        where: { providerId: "facebook", accountId },
        select: { userId: true, user: { select: { email: true } } },
      });
      if (!account?.user.email) {
        return null;
      }
      return targetFor(account.userId, account.user.email);
    },
    async findByUserId(userId) {
      const user = await prisma.user.findFirst({
        where: { id: userId },
        select: { id: true, email: true },
      });
      if (!user) {
        return null;
      }
      return targetFor(user.id, user.email);
    },
    async deleteIdentity(plan: DeletionPlan) {
      const children = await prisma.user.findMany({ where: { parentUserId: plan.userId }, select: { id: true, email: true } });
      const plans = [plan];
      for (const child of children) {
        const target = await targetFor(child.id, child.email);
        if (target) {
          plans.push(planDeletion(target));
        }
      }
      const removed = new Set(plans.flatMap((item) => item.deleteTenantIds));
      const tasks: PrivacyTask[] = [];
      const usage = new Map<string, string[]>();
      for (const item of plans) {
        const tenants = await tenantsUsedBy(item.userId);
        usage.set(item.userId, tenants);
        tasks.push(...(await appleRevocationTasks(item.userId)));
        for (const tenantId of tenants.filter((id) => !removed.has(id))) {
          tasks.push(...(await webhookTasks(tenantId, item.userId, "account.deleted")));
        }
      }
      if (blobConfigured()) {
        tasks.push(...[...removed].map((tenantId): PrivacyTask => ({ kind: "blob-delete", tenantId })));
      }
      // Queue first so a crash partway through cannot lose a revocation or notification.
      await enqueuePrivacyTasks(tasks);

      for (const item of plans) {
        const where = { userId: item.userId };
        for (const tenantId of new Set([...(usage.get(item.userId) ?? []), ...item.leaveTenantIds])) {
          await withScope({ type: "tenant", tenantId }, async (db) => {
            await db.portalSession.deleteMany({ where });
            await db.accountGrant.deleteMany({ where });
            await db.membership.deleteMany({ where });
          });
        }
        await prisma.verification.deleteMany({
          where: {
            OR: [
              { identifier: { contains: item.email } },
              { value: { contains: item.email } },
              { value: { contains: item.userId } },
            ],
          },
        });
      }
      for (const tenantId of removed) {
        await withScope({ type: "tenant", tenantId }, async (db) => {
          await db.tenant.deleteMany({});
        });
      }
      await prisma.user.deleteMany({ where: { id: plan.userId } });
      runPrivacyTasksSoon(true);
    },
  };
}
