import "server-only";
import { getPrisma } from "@/server/db/client";
import { withScope } from "@/server/db/scoped";
import type { DeletionPlan, DeletionStore, UserDeletionTarget } from "@/server/privacy/data-deletion";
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
      for (const tenantId of plan.leaveTenantIds) {
        await withScope({ type: "tenant", tenantId }, async (db) => {
          await db.portalSession.deleteMany({ where: { userId: plan.userId } });
          await db.membership.deleteMany({ where: { userId: plan.userId } });
        });
      }
      for (const tenantId of plan.deleteTenantIds) {
        await withScope({ type: "tenant", tenantId }, async (db) => {
          await db.tenant.deleteMany({});
        });
      }
      await prisma.verification.deleteMany({ where: { identifier: plan.email } });
      await prisma.user.deleteMany({ where: { id: plan.userId } });
    },
  };
}
