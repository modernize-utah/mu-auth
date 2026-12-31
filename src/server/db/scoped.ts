import { randomBytes } from "node:crypto";
import { applyScope, type ScopeMode } from "@/server/tenancy/apply-scope";
import { getPrisma } from "@/server/db/client";

export function createId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("base64url")}`;
}

type Row = {
  id: string;
  tenantId: string;
  slug: string;
  name: string;
  brandPrimary: string;
  brandPrimaryForeground: string;
  logoUrl: string | null;
  radius: string;
  title: string;
  body: string;
  createdAt: Date;
  hash: string;
  description?: string;
  clientId?: string;
  clientSecretHash?: string | null;
  domain?: string;
  url?: string;
  email?: string;
  userId?: string;
  role?: string;
  authenticator?: string;
  expiresAt?: Date;
  revokedAt?: Date | null;
  consumedAt?: Date | null;
  sessionId?: string;
  codeHash?: string;
  redirectUri?: string;
  codeChallenge?: string;
  scope?: string;
  nonce?: string | null;
  tokenHash?: string;
  familyId?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  mobileClientId?: string | null;
  mobileCallbacks?: string[];
  mobileAccountScope?: boolean;
  iosLoginMode?: boolean;
  hideSocialLogin?: boolean;
  deletionWebhookUrl?: string | null;
  deletionWebhookSecret?: string | null;
  amr?: string | null;
  authTime?: Date | null;
  rotatedAt?: Date | null;
};

export type ScopedClient = {
  $executeRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
  tenant: {
    findFirst: (args?: object) => Promise<Row | null>;
    create: (args: { data: Record<string, unknown> }) => Promise<Row>;
    updateMany: (args: { where?: object; data: Record<string, unknown> }) => Promise<unknown>;
    deleteMany: (args: { where?: object }) => Promise<unknown>;
  };
  note: {
    findMany: (args?: object) => Promise<Row[]>;
    create: (args: { data: Record<string, unknown> }) => Promise<Row>;
  };
  apiKey: {
    findFirst: (args?: object) => Promise<Row | null>;
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
  membership: {
    findFirst: (args?: object) => Promise<Row | null>;
    findMany: (args?: object) => Promise<Row[]>;
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
    deleteMany: (args: { where: object }) => Promise<unknown>;
  };
  fileAsset: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
  accountDomain: {
    findMany: (args?: object) => Promise<Row[]>;
    createMany: (args: { data: Record<string, unknown>[] }) => Promise<unknown>;
    deleteMany: (args: { where?: object }) => Promise<unknown>;
  };
  accountCallback: {
    findMany: (args?: object) => Promise<Row[]>;
    createMany: (args: { data: Record<string, unknown>[] }) => Promise<unknown>;
    deleteMany: (args: { where?: object }) => Promise<unknown>;
  };
  accountAllowlist: {
    findMany: (args?: object) => Promise<Row[]>;
    createMany: (args: { data: Record<string, unknown>[] }) => Promise<unknown>;
    deleteMany: (args: { where?: object }) => Promise<unknown>;
  };
  portalSession: {
    findMany: (args?: object) => Promise<Row[]>;
    findFirst: (args?: object) => Promise<Row | null>;
    create: (args: { data: Record<string, unknown> }) => Promise<Row>;
    updateMany: (args: { where?: object; data: Record<string, unknown> }) => Promise<{ count: number }>;
    deleteMany: (args: { where?: object }) => Promise<unknown>;
  };
  oauthCode: {
    findFirst: (args?: object) => Promise<Row | null>;
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
    updateMany: (args: { where?: object; data: Record<string, unknown> }) => Promise<{ count: number }>;
  };
  accountGrant: {
    findMany: (args?: object) => Promise<Row[]>;
    createMany: (args: { data: Record<string, unknown>[]; skipDuplicates?: boolean }) => Promise<unknown>;
    deleteMany: (args: { where?: object }) => Promise<unknown>;
  };
  oauthRefreshToken: {
    findFirst: (args?: object) => Promise<Row | null>;
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
    updateMany: (args: { where?: object; data: Record<string, unknown> }) => Promise<{ count: number }>;
  };
};

async function applySessionSettings(tx: ScopedClient, mode: ScopeMode) {
  if (mode.type === "tenant") {
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${mode.tenantId}, true)`;
    return;
  }
  if (mode.type === "user") {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${mode.userId}, true)`;
    return;
  }
  if (mode.type === "slug") {
    await tx.$executeRaw`SELECT set_config('app.tenant_slug', ${mode.slug}, true)`;
    return;
  }
  if (mode.type === "api-key") {
    await tx.$executeRaw`SELECT set_config('app.api_key_hash', ${mode.hash}, true)`;
    return;
  }
  if (mode.type === "client") {
    await tx.$executeRaw`SELECT set_config('app.client_id', ${mode.clientId}, true)`;
    return;
  }
  if (mode.type === "oauth-code") {
    await tx.$executeRaw`SELECT set_config('app.oauth_code_hash', ${mode.hash}, true)`;
    return;
  }
  if (mode.type === "oauth-refresh") {
    await tx.$executeRaw`SELECT set_config('app.oauth_refresh_hash', ${mode.hash}, true)`;
    return;
  }
  await tx.$executeRaw`SELECT set_config('app.tenant_id', ${mode.tenantId}, true)`;
}

export async function withScope<T>(mode: ScopeMode, run: (db: ScopedClient) => Promise<T>): Promise<T> {
  const prisma = getPrisma().$extends({
    query: {
      $allModels: {
        async $allOperations({
          model,
          operation,
          args,
          query,
        }: {
          model: string;
          operation: string;
          args: unknown;
          query: (args: unknown) => Promise<unknown>;
        }) {
          return query(applyScope(mode, model, operation, (args ?? {}) as never));
        },
      },
    },
  });

  return prisma.$transaction(async (tx) => {
    const db = tx as unknown as ScopedClient;
    await applySessionSettings(db, mode);
    return run(db);
  });
}
