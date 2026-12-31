import { TenantScopeError } from "@/server/tenancy/errors";
import { assertTenantId, assertTenantSlug, assertUserId } from "@/server/tenancy/tenant-id";

export type ScopeMode =
  | { type: "tenant"; tenantId: string }
  | { type: "user"; userId: string }
  | { type: "slug"; slug: string }
  | { type: "api-key"; hash: string }
  | { type: "client"; clientId: string; includeSecret: boolean }
  | { type: "oauth-code"; hash: string }
  | { type: "oauth-refresh"; hash: string }
  | { type: "provision"; tenantId: string };

export type ScopeArgs = {
  where?: Record<string, unknown>;
  data?: unknown;
  select?: Record<string, boolean>;
};

const CHILD_MODELS = new Set([
  "Note",
  "Membership",
  "ApiKey",
  "FileAsset",
  "AccountDomain",
  "AccountCallback",
  "AccountAllowlist",
  "PortalSession",
  "OauthCode",
  "OauthRefreshToken",
  "AccountGrant",
]);

const PUBLIC_BRAND_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  clientId: true,
  brandPrimary: true,
  brandPrimaryForeground: true,
  logoUrl: true,
  radius: true,
} as const;

const CLIENT_PUBLIC_SELECT = {
  ...PUBLIC_BRAND_SELECT,
  mobileClientId: true,
  iosLoginMode: true,
  hideSocialLogin: true,
} as const;

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TenantScopeError(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function mergeTenantWhere(tenantId: string, where: Record<string, unknown> | undefined) {
  if (where && "tenantId" in where && where.tenantId !== tenantId) {
    throw new TenantScopeError("Query tenant does not match the active tenant");
  }
  return { AND: [where ?? {}, { tenantId }] };
}

function scopeChild(tenantId: string, operation: string, args: ScopeArgs): ScopeArgs {
  if (operation === "create") {
    const data = asRecord(args.data, "Create data");
    if (data.tenantId !== undefined && data.tenantId !== tenantId) {
      throw new TenantScopeError("Create tenant does not match the active tenant");
    }
    return { ...args, data: { ...data, tenantId } };
  }

  if (operation === "createMany") {
    const rows = Array.isArray(args.data) ? args.data : [args.data];
    return {
      ...args,
      data: rows.map((row) => {
        const data = asRecord(row, "Create data");
        if (data.tenantId !== undefined && data.tenantId !== tenantId) {
          throw new TenantScopeError("Create tenant does not match the active tenant");
        }
        return { ...data, tenantId };
      }),
    };
  }

  if (operation === "update" || operation === "delete" || operation === "upsert") {
    throw new TenantScopeError(
      "Use updateMany or deleteMany so the tenant filter cannot be dropped",
    );
  }

  return { ...args, where: mergeTenantWhere(tenantId, args.where) };
}

export function applyScope(
  mode: ScopeMode,
  model: string,
  operation: string,
  args: ScopeArgs = {},
): ScopeArgs {
  if (operation === "findUnique" || operation === "findUniqueOrThrow") {
    throw new TenantScopeError(
      "findUnique cannot take a tenant filter. Use findFirst or updateMany.",
    );
  }

  if (mode.type === "tenant") {
    assertTenantId(mode.tenantId);
    if (model === "Tenant") {
      if (operation === "create" || operation === "createMany") {
        throw new TenantScopeError("Provision a tenant with the provision scope");
      }
      if (operation === "update" || operation === "delete" || operation === "upsert") {
        throw new TenantScopeError("Use updateMany for tenant records");
      }
      return {
        ...args,
        where: { AND: [args.where ?? {}, { id: mode.tenantId }] },
      };
    }
    if (!CHILD_MODELS.has(model)) {
      throw new TenantScopeError(`Model ${model} is not tenant scoped`);
    }
    return scopeChild(mode.tenantId, operation, args);
  }

  if (mode.type === "user") {
    assertUserId(mode.userId);
    const readsMembership = model === "Membership" && (operation === "findFirst" || operation === "findMany");
    const readsSession =
      model === "PortalSession" &&
      (operation === "findFirst" || operation === "findMany" || operation === "updateMany");
    const readsGrant = model === "AccountGrant" && (operation === "findFirst" || operation === "findMany");
    if (!readsMembership && !readsSession && !readsGrant) {
      throw new TenantScopeError("User lookup can only read memberships or that user's sessions");
    }
    const where = args.where ?? {};
    if ("userId" in where && where.userId !== mode.userId) {
      throw new TenantScopeError("Query user does not match the active user");
    }
    return { ...args, where: { AND: [where, { userId: mode.userId }] } };
  }

  if (mode.type === "slug") {
    assertTenantSlug(mode.slug);
    if (model !== "Tenant" || operation !== "findFirst") {
      throw new TenantScopeError("Public brand lookup can only read a tenant brand");
    }
    return {
      ...args,
      where: { AND: [args.where ?? {}, { slug: mode.slug }] },
      select: { ...PUBLIC_BRAND_SELECT },
    };
  }

  if (mode.type === "api-key") {
    if (!/^[a-f0-9]{64}$/.test(mode.hash)) {
      throw new TenantScopeError("Invalid API key hash");
    }
    if (model !== "ApiKey" || operation !== "findFirst") {
      throw new TenantScopeError("API key lookup can only read an API key");
    }
    return {
      ...args,
      where: { AND: [args.where ?? {}, { hash: mode.hash, revokedAt: null }] },
    };
  }

  if (mode.type === "client") {
    if (!/^muc_[A-Za-z0-9_-]{16,80}$/.test(mode.clientId)) {
      throw new TenantScopeError("Invalid client id");
    }
    if (model !== "Tenant" || operation !== "findFirst") {
      throw new TenantScopeError("Client lookup can only read an account");
    }
    const scoped = {
      ...args,
      where: {
        AND: [args.where ?? {}, mode.clientId.startsWith("muc_m_") ? { mobileClientId: mode.clientId } : { clientId: mode.clientId }],
      },
    };
    if (mode.includeSecret) {
      return scoped;
    }
    return { ...scoped, select: { ...CLIENT_PUBLIC_SELECT } };
  }

  if (mode.type === "oauth-code") {
    if (!/^[a-f0-9]{64}$/.test(mode.hash)) {
      throw new TenantScopeError("Invalid authorization code hash");
    }
    if (model !== "OauthCode" || operation !== "findFirst") {
      throw new TenantScopeError("Authorization code lookup can only read a code");
    }
    return {
      ...args,
      where: { AND: [args.where ?? {}, { codeHash: mode.hash, consumedAt: null }] },
    };
  }

  if (mode.type === "oauth-refresh") {
    if (!/^[a-f0-9]{64}$/.test(mode.hash)) {
      throw new TenantScopeError("Invalid refresh token hash");
    }
    if (model !== "OauthRefreshToken" || operation !== "findFirst") {
      throw new TenantScopeError("Refresh token lookup can only read a refresh token");
    }
    return {
      ...args,
      where: { AND: [args.where ?? {}, { tokenHash: mode.hash }] },
    };
  }

  assertTenantId(mode.tenantId);
  if (model !== "Tenant" || operation !== "create") {
    throw new TenantScopeError("Provisioning can only create a tenant");
  }
  const data = asRecord(args.data, "Create data");
  if (data.id !== mode.tenantId) {
    throw new TenantScopeError("Provisioned tenant does not match the active scope");
  }
  return { ...args, data };
}
