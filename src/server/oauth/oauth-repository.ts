import "server-only";
import type { OauthAccount, OauthRepository, PortalSessionRecord, StoredCode, StoredRefresh } from "@/server/oauth/oauth-service";
import { createId, withScope } from "@/server/db/scoped";
import { getPrisma } from "@/server/db/client";

async function accountDetails(accountId: string, clientId?: string): Promise<OauthAccount | null> {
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
    const mobile = Boolean(clientId && tenant.mobileClientId === clientId);
    return {
      id: tenant.id,
      clientId: mobile ? (tenant.mobileClientId ?? "") : (tenant.clientId ?? ""),
      clientSecretHash: mobile ? null : (tenant.clientSecretHash ?? null),
      title: tenant.name,
      domains: domains.flatMap((row) => (row.domain ? [row.domain] : [])),
      callbacks: mobile ? (tenant.mobileCallbacks ?? []) : callbacks.flatMap((row) => (row.url ? [row.url] : [])),
      allowlist: allowlist.flatMap((row) => (row.email ? [row.email] : [])),
      mobile,
      accountScope: mobile && Boolean(tenant.mobileAccountScope),
      iosLoginMode: mobile || Boolean(tenant.iosLoginMode),
      hideSocialLogin: Boolean(tenant.hideSocialLogin),
    };
  });
}

export async function findOauthAccount(clientId: string): Promise<OauthAccount | null> {
  if (!/^muc_[A-Za-z0-9_-]{16,80}$/.test(clientId)) {
    return null;
  }
  const found = await withScope({ type: "client", clientId, includeSecret: false }, async (db) => db.tenant.findFirst({}));
  if (!found?.id) {
    return null;
  }
  const account = await accountDetails(found.id, clientId);
  return account && account.clientId === clientId ? account : null;
}

function refreshData(input: StoredRefresh & { tokenHash: string }) {
  return {
    id: createId("refresh"),
    tenantId: input.accountId,
    userId: input.userId,
    sessionId: input.sessionId,
    authenticator: input.authenticator,
    tokenHash: input.tokenHash,
    familyId: input.familyId,
    scope: input.scope,
    nonce: input.nonce,
    clientId: input.clientId,
    expiresAt: input.expiresAt,
    revokedAt: input.revokedAt,
  };
}

export function createOauthRepository(): OauthRepository {
  return {
    async findAccountByClientId(clientId) {
      return findOauthAccount(clientId);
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
            clientId: input.clientId ?? null,
            amr: input.amr ?? null,
            authTime: input.authTime ?? null,
          },
        });
        await db.accountGrant.createMany({
          data: [{ id: createId("grant"), tenantId: input.accountId, userId: input.userId }],
          skipDuplicates: true,
        });
        return {
          clientId: session.clientId,
          amr: session.amr,
          authTime: session.authTime,
          createdAt: session.createdAt,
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
          clientId: session.clientId,
          amr: session.amr,
          authTime: session.authTime,
          createdAt: session.createdAt,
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
            clientId: input.clientId,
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
      const clientId = found.clientId || (await accountDetails(found.tenantId))?.clientId || "";
      const stored: StoredCode = {
        accountId: found.tenantId,
        userId: found.userId ?? "",
        sessionId: found.sessionId ?? "",
        authenticator: found.authenticator ?? "",
        redirectUri: found.redirectUri ?? "",
        codeChallenge: found.codeChallenge ?? "",
        scope: found.scope ?? "",
        nonce: found.nonce ?? null,
        clientId,
        expiresAt: found.expiresAt,
      };
      return stored;
    },

    async saveRefresh(input) {
      await withScope({ type: "tenant", tenantId: input.accountId }, async (db) => {
        await db.oauthRefreshToken.create({ data: refreshData(input) });
      });
    },

    async rotateRefresh({ tokenHash, now, next }) {
      return withScope({ type: "tenant", tenantId: next.accountId }, async (db) => {
        const updated = await db.oauthRefreshToken.updateMany({
          where: { tokenHash, revokedAt: null },
          data: { revokedAt: now, rotatedAt: now },
        });
        if (updated.count !== 1) {
          return false;
        }
        await db.oauthRefreshToken.create({ data: refreshData(next) });
        await db.portalSession.updateMany({ where: { id: next.sessionId }, data: { expiresAt: next.expiresAt } });
        return true;
      });
    },

    async findRefresh(tokenHash) {
      const found = await withScope({ type: "oauth-refresh", hash: tokenHash }, async (db) => {
        return db.oauthRefreshToken.findFirst({ where: { tokenHash } });
      });
      if (!found?.tenantId || !found.expiresAt) {
        return null;
      }
      const clientId = found.clientId || (await accountDetails(found.tenantId))?.clientId || "";
      const stored: StoredRefresh = {
        accountId: found.tenantId,
        userId: found.userId ?? "",
        sessionId: found.sessionId ?? "",
        authenticator: found.authenticator ?? "",
        familyId: found.familyId ?? "",
        scope: found.scope ?? "",
        nonce: found.nonce ?? null,
        clientId,
        expiresAt: found.expiresAt,
        revokedAt: found.revokedAt ?? null,
        rotatedAt: found.rotatedAt ?? null,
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
      return { id: user.id, email: user.email, name: user.name, emailVerified: user.emailVerified, childAccount: Boolean(user.parentUserId) };
    },
  };
}

export async function findPublicClient(clientId: string) {
  if (!/^muc_[A-Za-z0-9_-]{16,80}$/.test(clientId)) {
    return null;
  }
  const tenant = await withScope({ type: "client", clientId, includeSecret: false }, async (db) => {
    return db.tenant.findFirst({});
  });
  if (!tenant?.id) {
    return null;
  }
  return {
    id: tenant.id,
    title: tenant.name,
    description: tenant.description ?? "",
    imageUrl: tenant.logoUrl,
    clientId,
    mobile: tenant.mobileClientId === clientId,
    iosLoginMode: tenant.mobileClientId === clientId || Boolean(tenant.iosLoginMode),
    hideSocialLogin: Boolean(tenant.hideSocialLogin),
  };
}
