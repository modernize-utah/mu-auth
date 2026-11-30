import { randomUUID } from "node:crypto";
import { TenantScopeError } from "@/server/tenancy/errors";
import { assertTenantId } from "@/server/tenancy/tenant-id";

const FILE_NAME = /^[a-zA-Z0-9._-]{1,120}$/;

export function tenantBlobPath(tenantId: string, filename: string): string {
  assertTenantId(tenantId);
  const base = filename.split(/[/\\]/).pop() ?? "";
  if (!FILE_NAME.test(base) || base === "." || base === "..") {
    throw new TenantScopeError("Unsafe file name");
  }
  return `tenants/${tenantId}/${randomUUID()}-${base}`;
}

export function assertTenantBlobPath(tenantId: string, pathname: string): void {
  assertTenantId(tenantId);
  const prefix = `tenants/${tenantId}/`;
  if (!pathname.startsWith(prefix) || pathname.includes("..") || pathname.includes("\\")) {
    throw new TenantScopeError("Blob path is outside the active tenant");
  }
}
