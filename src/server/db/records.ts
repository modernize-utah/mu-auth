import type { Note } from "@/server/notes/notes-service";
import type { TenantBrand } from "@/lib/brand";
import { createId, withScope } from "@/server/db/scoped";
import { generateApiKey } from "@/server/auth/credentials";
import { createAccountIds } from "@/server/accounts/account-service";
import { defaultEnabledProviders } from "@/lib/providers";
import { canManageAccount, preferredManagedTenantId } from "@/server/accounts/account-policy";
import { personalTenantSlug } from "@/server/tenancy/tenant-id";

type TenantRecord = {
  id: string;
  slug: string;
  name: string;
  brandPrimary: string;
  brandPrimaryForeground: string;
  logoUrl: string | null;
  radius: string;
};

function toBrand(row: TenantRecord): TenantBrand {
  return {
    slug: row.slug,
    name: row.name,
    primary: row.brandPrimary,
    foreground: row.brandPrimaryForeground,
    logoUrl: row.logoUrl,
    radius: row.radius,
  };
}

export async function findTenantIdBySlug(slug: string): Promise<string | null> {
  return withScope({ type: "slug", slug }, async (db) => {
    const tenant = await db.tenant.findFirst({ where: { slug } });
    return tenant?.id ?? null;
  });
}

export async function provisionTenant(input: { slug: string; name: string; description?: string }) {
  const id = createId("tenant");
  const credentials = createAccountIds();
  await withScope({ type: "provision", tenantId: id }, async (db) => {
    await db.tenant.create({
      data: {
        id,
        slug: input.slug,
        name: input.name,
        description: input.description ?? "",
        clientId: credentials.clientId,
        clientSecretHash: null,
      },
    });
  });
  return id;
}

export async function seedAccountProviders(tenantId: string) {
  await withScope({ type: "tenant", tenantId }, async (db) => {
    const existing = await db.accountProvider.findMany();
    if (existing.length > 0) {
      return;
    }
    const enabled = new Set(defaultEnabledProviders());
    await db.accountProvider.createMany({
      data: [...enabled].map((provider) => ({
        id: createId("prov"),
        tenantId,
        provider,
        enabled: true,
      })),
    });
  });
}

export async function ensureTenant(input: { slug: string; name: string; description?: string }) {
  const existing = await findTenantIdBySlug(input.slug);
  if (existing) {
    return existing;
  }
  try {
    return await provisionTenant(input);
  } catch (error) {
    const winner = await findTenantIdBySlug(input.slug);
    if (winner) {
      return winner;
    }
    throw error;
  }
}

export async function findTenantIdForUser(userId: string): Promise<string | null> {
  return withScope({ type: "user", userId }, async (db) => {
    const memberships = await db.membership.findMany({ where: { userId } });
    return preferredManagedTenantId(memberships);
  });
}

export async function confirmMembership(userId: string, tenantId: string): Promise<boolean> {
  return withScope({ type: "tenant", tenantId }, async (db) => {
    const membership = await db.membership.findFirst({ where: { userId } });
    return canManageAccount(membership?.role);
  });
}

export async function ensurePersonalTenant(user: { id: string; email: string; name: string }) {
  const existing = await findTenantIdForUser(user.id);
  if (existing) {
    return existing;
  }
  const slug = personalTenantSlug(user.id);
  const tenantId = await ensureTenant({
    slug,
    name: user.name || user.email,
    description: "Personal account",
  });
  await addMembership(tenantId, user.id, "owner");
  await seedAccountProviders(tenantId);
  return tenantId;
}

export async function findPublicBrand(slug: string): Promise<TenantBrand | null> {
  return withScope({ type: "slug", slug }, async (db) => {
    const tenant = await db.tenant.findFirst({ where: { slug } });
    if (!tenant) {
      return null;
    }
    return toBrand(tenant as TenantRecord);
  });
}

export async function readBrand(tenantId: string): Promise<TenantBrand | null> {
  return withScope({ type: "tenant", tenantId }, async (db) => {
    const tenant = await db.tenant.findFirst();
    return tenant ? toBrand(tenant as TenantRecord) : null;
  });
}

export async function writeBrand(tenantId: string, brand: TenantBrand): Promise<TenantBrand> {
  await withScope({ type: "tenant", tenantId }, async (db) => {
    await db.tenant.updateMany({
      where: {},
      data: {
        slug: brand.slug,
        name: brand.name,
        brandPrimary: brand.primary,
        brandPrimaryForeground: brand.foreground,
        logoUrl: brand.logoUrl,
        radius: brand.radius,
      },
    });
  });
  return brand;
}

export async function listTenantNotes(tenantId: string): Promise<Note[]> {
  return withScope({ type: "tenant", tenantId }, async (db) => {
    const notes = await db.note.findMany({ orderBy: { createdAt: "desc" } });
    return notes.map((note) => ({
      id: note.id,
      tenantId: note.tenantId,
      title: note.title,
      body: note.body,
      createdAt: note.createdAt.toISOString(),
    }));
  });
}

export async function createTenantNote(
  tenantId: string,
  input: { title: string; body: string },
): Promise<Note> {
  return withScope({ type: "tenant", tenantId }, async (db) => {
    const note = await db.note.create({
      data: {
        id: createId("note"),
        tenantId,
        title: input.title,
        body: input.body,
      },
    });
    return {
      id: note.id,
      tenantId: note.tenantId,
      title: note.title,
      body: note.body,
      createdAt: note.createdAt.toISOString(),
    };
  });
}

export async function findActiveApiKey(hash: string): Promise<{ tenantId: string } | null> {
  return withScope({ type: "api-key", hash }, async (db) => {
    const key = await db.apiKey.findFirst({ where: { hash, revokedAt: null } });
    return key ? { tenantId: key.tenantId } : null;
  });
}

export async function issueApiKey(tenantId: string, name: string) {
  const key = generateApiKey();
  await withScope({ type: "tenant", tenantId }, async (db) => {
    await db.apiKey.create({
      data: {
        id: createId("key"),
        tenantId,
        name,
        prefix: key.prefix,
        hash: key.hash,
      },
    });
  });
  return key;
}

export async function addMembership(tenantId: string, userId: string, role = "member") {
  await withScope({ type: "tenant", tenantId }, async (db) => {
    const existing = await db.membership.findFirst({ where: { userId } });
    if (existing) {
      return;
    }
    await db.membership.create({
      data: { id: createId("member"), tenantId, userId, role },
    });
  });
}

export async function removeMembership(tenantId: string, userId: string) {
  await withScope({ type: "tenant", tenantId }, async (db) => {
    await db.membership.deleteMany({ where: { userId } });
  });
}

export async function recordFile(
  tenantId: string,
  file: { pathname: string; contentType: string; size: number },
) {
  await withScope({ type: "tenant", tenantId }, async (db) => {
    await db.fileAsset.create({
      data: {
        id: createId("file"),
        tenantId,
        pathname: file.pathname,
        contentType: file.contentType || "application/octet-stream",
        size: file.size,
      },
    });
  });
}
