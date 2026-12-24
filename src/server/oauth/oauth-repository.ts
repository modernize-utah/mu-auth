import "server-only";
import type { OauthAccount, OauthRepository, PortalSessionRecord, StoredCode, StoredRefresh } from "@/server/oauth/oauth-service";
import { createId, withScope } from "@/server/db/scoped";
import { getPrisma } from "@/server/db/client";

function asAccount(row: {
  id: string;
  name: string;
  clientId?: string;
  clientSecretHash?: string | null;
  domains: string[];
  callbacks: string[];
  allowlist: string[];
}): OauthAccount {
  return {
    id: row.id,
    clientId: row.clientId ?? "",
    clientSecretHash: row.clientSecretHash ?? null,
    title: row.name,
    domains: row.domains,
    callbacks: row.callbacks,
    allowlist: row.allowlist,
  };
}

async function accountDetails(accountId: string, includeSecret: boolean) {
  return withScope({ type: "tenant", tenantId: accountId }, async (db) => {
    const tenant = await db.tenant.findFirst();
    if (!tenant) {
      return null;
    }
    const [domains, callbacks, allowlist] = await Promise.all([
      db.accountDomain.findMany(),
      db.accountCallback.findMany(),
      db.accountAllowlist.findMany(),
    ]);
    return asAccount({
      id: tenant.id,
      name: tenant.name,
      clientId: tenant.clientId,
      clientSecretHash: includeSecret ? tenant.clientSecretHash : null,
      domains: domains.flatMap((row) => (row.domain ? [row.domain] : [])),
      callbacks: callbacks.flatMap((row) => (row.url ? [row.url] : [])),
      allowlist: allowlist.flatMap((row) => (row.email ? [row.email] : [])),
    });
  });
}

export function createOauthRepository(): OauthRepository {
  return {
    async findAccountByClientId(clientId) {
      const found = await withScope({ type: "client", clientId, includeSecret: true }, async (db) => {
        return db.tenant.findFirst({ where: { clientId } });
      });
      if (!found?.id) {
        return null;
      }
      const account = await accountDetails(found.id, true);
      if (!account || account.clientId !== clientId) {
        return null;
      }
      return account;
    },

    async createSession(input) {
      return withScope({ type: "tenant", tenantId: input.accountId }, async (db) => {
        const session = await db.portalSession.create({
          data: {
            id: createId("psess"),
            tenantId: input.accountId,
            userId: input.userId,
            authenticator: input.authenticator,
            expiresAt: input.expiresAt,
            ipAddress: input.ipAddress,
            userAgent: input.userAgent,
          },
        });
        return {
          id: session.id,
          accountId: session.tenantId,
          userId: session.userId ?? input.userId,
          authenticator: session.authenticator ?? input.authenticator,
          expiresAt: session.expiresAt ?? input.expiresAt,
          revokedAt: null,
        } satisfies PortalSessionRecord;
      });
    },

    async findSession(sessionId, accountId) {
      return withScope({ type: "tenant", tenantId: accountId }, async (db) => {
        const session = await db.portalSession.findFirst({ where: { id: sessionId } });
        if (!session?.expiresAt) {
          return null;
        }
        return {
          id: session.id,
          accountId: session.tenantId,
          userId: session.userId ?? "",
          authenticator: session.authenticator ?? "",
          expiresAt: session.expiresAt,
          revokedAt: session.revokedAt ?? null,
        } satisfies PortalSessionRecord;
      });
    },

    async revokeSession(sessionId, accountId) {
      await withScope({ type: "tenant", tenantId: accountId }, async (db) => {
        await db.portalSession.updateMany({
          where: { id: sessionId },
          data: { revokedAt: new Date() },
        });
      });
    },

    async saveCode(input) {
      await withScope({ type: "tenant", tenantId: input.accountId }, async (db) => {
        await db.oauthCode.create({
          data: {
            id: createId("code"),
            tenantId: input.accountId,
            userId: input.userId,
            sessionId: input.sessionId,
            authenticator: input.authenticator,
            codeHash: input.codeHash,
            redirectUri: input.redirectUri,
            codeChallenge: input.codeChallenge,
            scope: input.scope,
            nonce: input.nonce,
            expiresAt: input.expiresAt,
          },
        });
      });
    },

    async consumeCode(codeHash, now) {
      const found = await withScope({ type: "oauth-code", hash: codeHash }, async (db) => {
        return db.oauthCode.findFirst({ where: { codeHash } });
      });
      if (!found?.tenantId || !found.expiresAt || found.expiresAt <= now) {
        return null;
      }
      const updated = await withScope({ type: "tenant", tenantId: found.tenantId }, async (db) => {
        return db.oauthCode.updateMany({
          where: { codeHash, consumedAt: null },
          data: { consumedAt: now },
        });
      });
      if (!updated || updated.count !== 1) {
        return null;
      }
      const account = await accountDetails(found.tenantId, false);
      const stored: StoredCode = {
        accountId: found.tenantId,
        userId: found.userId ?? "",
        sessionId: found.sessionId ?? "",
        authenticator: found.authenticator ?? "",
        redirectUri: found.redirectUri ?? "",
        codeChallenge: found.codeChallenge ?? "",
        scope: found.scope ?? "",
        nonce: found.nonce ?? null,
        clientId: account?.clientId ?? "",
        expiresAt: found.expiresAt,
      };
      return stored;
    },

    async saveRefresh(input) {
      await withScope({ type: "tenant", tenantId: input.accountId }, async (db) => {
        await db.oauthRefreshToken.create({
          data: {
            id: createId("refresh"),
            tenantId: input.accountId,
            userId: input.userId,
            sessionId: input.sessionId,
            authenticator: input.authenticator,
            tokenHash: input.tokenHash,
            familyId: input.familyId,
            scope: input.scope,
            nonce: input.nonce,
            expiresAt: input.expiresAt,
            revokedAt: input.revokedAt,
          },
        });
      });
    },

    async findRefresh(tokenHash) {
      const found = await withScope({ type: "oauth-refresh", hash: tokenHash }, async (db) => {
        return db.oauthRefreshToken.findFirst({ where: { tokenHash } });
      });
      if (!found?.tenantId || !found.expiresAt) {
        return null;
      }
      const account = await accountDetails(found.tenantId, false);
      const stored: StoredRefresh = {
        accountId: found.tenantId,
        userId: found.userId ?? "",
        sessionId: found.sessionId ?? "",
        authenticator: found.authenticator ?? "",
        familyId: found.familyId ?? "",
        scope: found.scope ?? "",
        nonce: found.nonce ?? null,
        clientId: account?.clientId ?? "",
        expiresAt: found.expiresAt,
        revokedAt: found.revokedAt ?? null,
      };
      return stored;
    },

    async revokeRefreshFamily(accountId, familyId) {
      await withScope({ type: "tenant", tenantId: accountId }, async (db) => {
        await db.oauthRefreshToken.updateMany({
          where: { familyId },
          data: { revokedAt: new Date() },
        });
      });
    },

    async findUser(userId) {
      const user = await getPrisma().user.findFirst({ where: { id: userId } });
      if (!user) {
        return null;
      }
      return { id: user.id, email: user.email, name: user.name };
    },
  };
}

export async function findPublicClient(clientId: string) {
  if (!/^muc_[A-Za-z0-9_-]{16,80}$/.test(clientId)) {
    return null;
  }
  const tenant = await withScope({ type: "client", clientId, includeSecret: false }, async (db) => {
    return db.tenant.findFirst({ where: { clientId } });
  });
  if (!tenant?.id) {
    return null;
  }
  return {
    id: tenant.id,
    title: tenant.name,
    description: tenant.description ?? "",
    imageUrl: tenant.logoUrl,
    clientId: tenant.clientId ?? clientId,
  };
}
