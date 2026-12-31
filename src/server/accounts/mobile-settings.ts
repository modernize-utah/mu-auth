import { randomBytes } from "node:crypto";
import * as z from "zod";
import type { MobileSettings, MobileSettingsUpdate } from "@/lib/bff-types";
import { hostAllowed, mobileCallbackAllowed, normalizeMobileCallback } from "@/server/accounts/account-policy";
import { AccountAccessError } from "@/server/accounts/errors";
import { seal } from "@/server/oauth/seal";
import { ValidationError } from "@/server/tenancy/errors";

export const mobileSettingsSchema = z.object({
  enabled: z.boolean(),
  callbacks: z.array(z.string()).max(20).default([]),
  accountScope: z.boolean().default(false),
  iosLoginMode: z.boolean().default(false),
  hideSocialLogin: z.boolean().default(false),
  webhookUrl: z.string().nullable().default(null),
  rotateWebhookSecret: z.boolean().optional(),
});

export type StoredMobileSettings = {
  mobileClientId: string | null;
  mobileCallbacks: string[];
  mobileAccountScope: boolean;
  iosLoginMode: boolean;
  hideSocialLogin: boolean;
  deletionWebhookUrl: string | null;
  deletionWebhookSecret: string | null;
};

export type MobileSettingsStore = {
  read(accountId: string): Promise<StoredMobileSettings>;
  write(accountId: string, settings: StoredMobileSettings, revokeClientId: string | null): Promise<void>;
};

function toPublic(stored: StoredMobileSettings): MobileSettings {
  return {
    mobileClientId: stored.mobileClientId,
    callbacks: stored.mobileCallbacks,
    accountScope: stored.mobileAccountScope,
    iosLoginMode: stored.iosLoginMode,
    hideSocialLogin: stored.hideSocialLogin,
    webhookUrl: stored.deletionWebhookUrl,
  };
}

function normalizeWebhook(value: string | null, domains: string[]): string | null {
  if (!value?.trim()) {
    return null;
  }
  let url: URL | null = null;
  try {
    url = new URL(value.trim());
  } catch {
    // Reported below.
  }
  if (!url || url.protocol !== "https:" || url.username || url.password || !hostAllowed(domains, url.hostname)) {
    throw new ValidationError("The deletion webhook must be an https URL on an approved domain");
  }
  return url.href;
}

export function createMobileSettingsService(deps: {
  findManaged: (userId: string, accountId: string) => Promise<{ id: string; domains: string[] } | null>;
  store: MobileSettingsStore;
  secret: string;
}) {
  async function managed(userId: string, accountId: string) {
    const account = await deps.findManaged(userId, accountId);
    if (!account) {
      throw new AccountAccessError("Account not found", 404);
    }
    return account;
  }
  return {
    async get(userId: string, accountId: string) {
      await managed(userId, accountId);
      return toPublic(await deps.store.read(accountId));
    },
    async update(userId: string, accountId: string, input: MobileSettingsUpdate): Promise<MobileSettings> {
      const account = await managed(userId, accountId);
      const callbacks = [...new Set(input.callbacks.map(normalizeMobileCallback))];
      if (callbacks.some((callback) => !mobileCallbackAllowed(callbacks, account.domains, callback))) {
        throw new ValidationError("Each https mobile callback must be on an approved domain");
      }
      const webhookUrl = normalizeWebhook(input.webhookUrl, account.domains);
      const existing = await deps.store.read(accountId);
      const mobileClientId = input.enabled ? (existing.mobileClientId ?? `muc_m_${randomBytes(18).toString("base64url")}`) : null;
      const webhookSecret =
        webhookUrl && (!existing.deletionWebhookSecret || input.rotateWebhookSecret) ? `muw_${randomBytes(32).toString("base64url")}` : undefined;
      const next: StoredMobileSettings = {
        mobileClientId,
        mobileCallbacks: callbacks,
        mobileAccountScope: input.accountScope,
        iosLoginMode: input.iosLoginMode,
        hideSocialLogin: input.hideSocialLogin,
        deletionWebhookUrl: webhookUrl,
        deletionWebhookSecret: !webhookUrl ? null : webhookSecret ? seal(webhookSecret, deps.secret) : existing.deletionWebhookSecret,
      };
      await deps.store.write(accountId, next, mobileClientId ? null : existing.mobileClientId);
      return { ...toPublic(next), ...(webhookSecret ? { webhookSecret } : {}) };
    },
  };
}
