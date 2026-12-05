import { canManageAccount } from "@/server/accounts/account-policy";
import { isAuthenticator, type Authenticator } from "@/lib/providers";
import type { AccountRecord, AccountRepository, PublicAccount } from "@/server/accounts/account-service";
import { createId, withScope } from "@/server/db/scoped";

type MembershipRow = { tenantId?: string; userId?: string; role?: string };

function providersFrom(rows: Array<{ provider?: string; enabled?: boolean }>): Authenticator[] {
  return rows.flatMap((row) =>
    row.enabled && row.provider && isAuthenticator(row.provider) ? [row.provider] : [],
  );
}

async function readAccount(accountId: string, role: AccountRecord["role"]): Promise<AccountRecord | null> {
  return withScope({ type: "tenant", tenantId: accountId }, async (db) => {
    const tenant = await db.tenant.findFirst();
    if (!tenant) {
      return null;
    }
    const [providers, domains, callbacks, allowlist] = await Promise.all([
      db.accountProvider.findMany(),
      db.accountDomain.findMany(),
      db.accountCallback.findMany(),
      db.accountAllowlist.findMany(),
    ]);
    return {
      id: tenant.id,
      slug: tenant.slug,
      title: tenant.name,
      description: tenant.description ?? "",
      imageUrl: tenant.logoUrl,
      clientId: tenant.clientId ?? "",
      clientSecretHash: tenant.clientSecretHash ?? null,
      providers: providersFrom(providers),
      domains: domains.flatMap((row) => (row.domain ? [row.domain] : [])),
      callbacks: callbacks.flatMap((row) => (row.url ? [row.url] : [])),
      allowlist: allowlist.flatMap((row) => (row.email ? [row.email] : [])),
      role,
    };
  });
}

export async function readPublicAccountImage(accountId: string): Promise<string | null> {
  return withScope({ type: "tenant", tenantId: accountId }, async (db) => {
    const tenant = await db.tenant.findFirst();
    return tenant?.logoUrl ?? null;
  });
}

export function createAccountRepository(): AccountRepository {
  return {
    async create(input) {
      await withScope({ type: "provision", tenantId: input.id }, async (db) => {
        await db.tenant.create({
          data: {
            id: input.id,
            slug: input.slug,
            name: input.title,
            description: input.description,
            logoUrl: input.imageUrl,
            clientId: input.clientId,
            clientSecretHash: input.clientSecretHash,
          },
        });
      });
      await withScope({ type: "tenant", tenantId: input.id }, async (db) => {
        await db.membership.create({
          data: { id: createId("member"), tenantId: input.id, userId: input.ownerUserId, role: "owner" },
        });
        await db.accountProvider.createMany({
          data: input.providers.map((provider) => ({
            id: createId("prov"),
            tenantId: input.id,
            provider,
            enabled: true,
          })),
        });
      });
    },

    async findForMember(accountId, userId) {
      const role = await withScope({ type: "tenant", tenantId: accountId }, async (db) => {
        const membership = await db.membership.findFirst({ where: { userId } });
        return membership?.role;
      });
      if (role !== "owner" && role !== "admin" && role !== "member") {
        return null;
      }
      return readAccount(accountId, role);
    },

    async listForUser(userId) {
      const memberships = (await withScope({ type: "user", userId }, async (db) => {
        return db.membership.findMany({ where: { userId } });
      })) as MembershipRow[];
      const accounts: PublicAccount[] = [];
      for (const membership of memberships) {
        const accountId = membership.tenantId;
        const role = membership.role;
        if (!accountId || !canManageAccount(role)) {
          continue;
        }
        const account = await readAccount(accountId, role);
        if (!account || account.id !== accountId) {
          continue;
        }
        accounts.push({
          id: account.id,
          slug: account.slug,
          title: account.title,
          description: account.description,
          imageUrl: account.imageUrl,
          clientId: account.clientId,
          providers: account.providers,
          domains: account.domains,
          callbacks: account.callbacks,
          allowlist: account.allowlist,
          role: account.role,
          hasClientSecret: Boolean(account.clientSecretHash),
        });
      }
      return accounts;
    },

    async replaceConfig(accountId, input) {
      await withScope({ type: "tenant", tenantId: accountId }, async (db) => {
        await db.tenant.updateMany({
          where: {},
          data: {
            name: input.title,
            description: input.description,
            logoUrl: input.imageUrl,
            ...(input.clientSecretHash === undefined ? {} : { clientSecretHash: input.clientSecretHash }),
          },
        });
        await db.accountProvider.deleteMany({ where: {} });
        await db.accountDomain.deleteMany({ where: {} });
        await db.accountCallback.deleteMany({ where: {} });
        await db.accountAllowlist.deleteMany({ where: {} });
        if (input.providers.length > 0) {
          await db.accountProvider.createMany({
            data: input.providers.map((provider) => ({
              id: createId("prov"),
              tenantId: accountId,
              provider,
              enabled: true,
            })),
          });
        }
        if (input.domains.length > 0) {
          await db.accountDomain.createMany({
            data: input.domains.map((domain) => ({ id: createId("dom"), tenantId: accountId, domain })),
          });
        }
        if (input.callbacks.length > 0) {
          await db.accountCallback.createMany({
            data: input.callbacks.map((url) => ({ id: createId("cb"), tenantId: accountId, url })),
          });
        }
        if (input.allowlist.length > 0) {
          await db.accountAllowlist.createMany({
            data: input.allowlist.map((email) => ({ id: createId("allow"), tenantId: accountId, email })),
          });
        }
      });
    },
  };
}
