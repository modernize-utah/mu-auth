import { randomBytes } from "node:crypto";
import { defaultEnabledProviders, type Authenticator } from "@/lib/providers";
import {
  normalizeAllowlistEmail,
  normalizeCallback,
  normalizeDescription,
  normalizeDomain,
  normalizeImageUrl,
  normalizeProviderList,
  normalizeTitle,
} from "@/server/accounts/account-policy";
import { sha256 } from "@/server/oauth/hash";
import { AccountAccessError } from "@/server/accounts/errors";
import { TenantScopeError, ValidationError } from "@/server/tenancy/errors";
import { assertTenantId, assertTenantSlug, assertUserId } from "@/server/tenancy/tenant-id";

export type AccountRecord = {
  id: string;
  slug: string;
  title: string;
  description: string;
  imageUrl: string | null;
  clientId: string;
  clientSecretHash: string | null;
  providers: Authenticator[];
  domains: string[];
  callbacks: string[];
  allowlist: string[];
  role: "owner" | "admin" | "member";
};

export type PublicAccount = Omit<AccountRecord, "clientSecretHash"> & {
  hasClientSecret: boolean;
};

export type AccountRepository = {
  create(input: {
    id: string;
    slug: string;
    title: string;
    description: string;
    imageUrl: string | null;
    clientId: string;
    clientSecretHash: string | null;
    ownerUserId: string;
    providers: Authenticator[];
  }): Promise<void>;
  findForMember(accountId: string, userId: string): Promise<AccountRecord | null>;
  listForUser(userId: string): Promise<PublicAccount[]>;
  replaceConfig(
    accountId: string,
    input: {
      title: string;
      description: string;
      imageUrl: string | null;
      providers: Authenticator[];
      domains: string[];
      callbacks: string[];
      allowlist: string[];
      clientSecretHash?: string | null;
    },
  ): Promise<void>;
};

export type CreatedAccount = PublicAccount & { clientSecret: string | null };

function toPublic(account: AccountRecord): PublicAccount {
  return {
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
  };
}

function assertSameAccount(account: AccountRecord, accountId: string): AccountRecord {
  if (account.id !== accountId) {
    throw new TenantScopeError("Account does not match the requested account");
  }
  return account;
}

function canConfigure(role: AccountRecord["role"]) {
  return role === "owner" || role === "admin";
}

export function createAccountService(
  repository: AccountRepository,
  ids: () => { id: string; clientId: string; clientSecret: string } = createAccountIds,
) {
  return {
    async create(
      userId: string,
      input: {
        title: string;
        slug: string;
        description?: string;
        imageUrl?: string | null;
        resolveImageUrl?: (accountId: string) => Promise<string>;
      },
    ): Promise<CreatedAccount> {
      assertUserId(userId);
      assertTenantSlug(input.slug);
      const title = normalizeTitle(input.title);
      const description = normalizeDescription(input.description ?? "");
      const generated = ids();
      assertTenantId(generated.id);
      if (input.resolveImageUrl && input.imageUrl?.trim()) {
        throw new ValidationError("Choose an image URL or an upload");
      }
      let imageUrl = normalizeImageUrl(input.imageUrl);
      if (input.resolveImageUrl) {
        imageUrl = normalizeImageUrl(await input.resolveImageUrl(generated.id));
        if (!imageUrl) {
          throw new ValidationError("Image URL must be an https URL");
        }
      }
      const providers = defaultEnabledProviders();
      await repository.create({
        id: generated.id,
        slug: input.slug,
        title,
        description,
        imageUrl,
        clientId: generated.clientId,
        clientSecretHash: sha256(generated.clientSecret),
        ownerUserId: userId,
        providers,
      });
      return {
        id: generated.id,
        slug: input.slug,
        title,
        description,
        imageUrl,
        clientId: generated.clientId,
        providers,
        domains: [],
        callbacks: [],
        allowlist: [],
        role: "owner",
        hasClientSecret: true,
        clientSecret: generated.clientSecret,
      };
    },

    async list(userId: string): Promise<PublicAccount[]> {
      assertUserId(userId);
      const accounts = await repository.listForUser(userId);
      return accounts.filter((account) => account.role);
    },

    async get(userId: string, accountId: string): Promise<PublicAccount | null> {
      assertUserId(userId);
      assertTenantId(accountId);
      const account = await repository.findForMember(accountId, userId);
      if (!account) {
        return null;
      }
      return toPublic(assertSameAccount(account, accountId));
    },

    async update(
      userId: string,
      accountId: string,
      input: {
        title: string;
        description: string;
        imageUrl?: string | null;
        resolveImageUrl?: (accountId: string) => Promise<string>;
        providers: string[];
        domains: string[];
        callbacks: string[];
        allowlist: string[];
        rotateSecret?: boolean;
      },
    ): Promise<PublicAccount & { clientSecret?: string }> {
      assertUserId(userId);
      assertTenantId(accountId);
      const existing = await repository.findForMember(accountId, userId);
      if (!existing) {
        throw new AccountAccessError("Account not found", 404);
      }
      assertSameAccount(existing, accountId);
      if (!canConfigure(existing.role)) {
        throw new AccountAccessError("Only an owner or admin can change this account", 403);
      }
      const title = normalizeTitle(input.title);
      const description = normalizeDescription(input.description);
      if (input.resolveImageUrl && input.imageUrl?.trim()) {
        throw new ValidationError("Choose an image URL or an upload");
      }
      const providers = normalizeProviderList(input.providers);
      const domains = [...new Set(input.domains.map(normalizeDomain))];
      const callbacks = [...new Set(input.callbacks.map(normalizeCallback))];
      const allowlist = [...new Set(input.allowlist.map(normalizeAllowlistEmail))];
      for (const callback of callbacks) {
        const host = new URL(callback).hostname;
        const allowed = domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
        if (!allowed) {
          throw new ValidationError("Each callback URL host must be an approved domain");
        }
      }
      let imageUrl = normalizeImageUrl(input.imageUrl);
      if (input.resolveImageUrl) {
        imageUrl = normalizeImageUrl(await input.resolveImageUrl(accountId));
        if (!imageUrl) {
          throw new ValidationError("Image URL must be an https URL");
        }
      }
      let clientSecret: string | undefined;
      let clientSecretHash: string | null | undefined;
      if (input.rotateSecret) {
        clientSecret = createAccountIds().clientSecret;
        clientSecretHash = sha256(clientSecret);
      }
      await repository.replaceConfig(accountId, {
        title,
        description,
        imageUrl,
        providers,
        domains,
        callbacks,
        allowlist,
        clientSecretHash,
      });
      return {
        ...toPublic({
          ...existing,
          title,
          description,
          imageUrl,
          providers,
          domains,
          callbacks,
          allowlist,
          clientSecretHash: clientSecretHash === undefined ? existing.clientSecretHash : clientSecretHash,
        }),
        clientSecret,
      };
    },
  };
}

export function createAccountIds() {
  return {
    id: `tenant_${randomBytes(12).toString("base64url")}`,
    clientId: `muc_${randomBytes(18).toString("base64url")}`,
    clientSecret: `mus_${randomBytes(32).toString("base64url")}`,
  };
}

export type AccountService = ReturnType<typeof createAccountService>;
