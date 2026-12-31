import "server-only";
import { createAccountService, type AccountService } from "@/server/accounts/account-service";
import { createMobileSettingsService, type MobileSettingsStore } from "@/server/accounts/mobile-settings";
import { withScope } from "@/server/db/scoped";
import { createAccountRepository } from "@/server/accounts/account-repository";
import { hasDatabase } from "@/server/db/client";

export function getAccountService() {
  if (!hasDatabase()) {
    return null;
  }
  return createAccountService(createAccountRepository());
}

const mobileStore: MobileSettingsStore = {
  async read(accountId) {
    const row = await withScope({ type: "tenant", tenantId: accountId }, (db) => db.tenant.findFirst());
    return {
      mobileClientId: row?.mobileClientId ?? null,
      mobileCallbacks: row?.mobileCallbacks ?? [],
      mobileAccountScope: row?.mobileAccountScope ?? false,
      iosLoginMode: row?.iosLoginMode ?? false,
      hideSocialLogin: row?.hideSocialLogin ?? false,
      deletionWebhookUrl: row?.deletionWebhookUrl ?? null,
      deletionWebhookSecret: row?.deletionWebhookSecret ?? null,
    };
  },
  async write(accountId, settings, revokeClientId) {
    await withScope({ type: "tenant", tenantId: accountId }, async (db) => {
      await db.tenant.updateMany({ data: settings });
      if (revokeClientId) {
        await db.portalSession.updateMany({ where: { clientId: revokeClientId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
    });
  },
};

export function getMobileSettingsService(accounts: AccountService) {
  return createMobileSettingsService({
    findManaged: (userId, accountId) => accounts.get(userId, accountId),
    store: mobileStore,
    secret: process.env.BETTER_AUTH_SECRET ?? "",
  });
}
