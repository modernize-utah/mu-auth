import { assertTenantBlobPath, tenantBlobPath } from "@/server/files/blob-path";
import { TenantScopeError } from "@/server/tenancy/errors";

describe("tenant blob paths", () => {
  it("prefixes the object key with the tenant", () => {
    const pathname = tenantBlobPath("tenant_acme", "report.pdf");
    expect(pathname.startsWith("tenants/tenant_acme/")).toBe(true);
    expect(pathname.endsWith("-report.pdf")).toBe(true);
    expect(() => assertTenantBlobPath("tenant_acme", pathname)).not.toThrow();
  });

  it("rejects traversal and another tenant's prefix", () => {
    const flattened = tenantBlobPath("tenant_acme", "../secret.txt");
    expect(flattened).not.toContain("..");
    expect(flattened.endsWith("-secret.txt")).toBe(true);
    expect(() => tenantBlobPath("tenant_acme", "..")).toThrow(TenantScopeError);
    expect(() => assertTenantBlobPath("tenant_acme", "tenants/tenant_beta/file.txt")).toThrow(
      TenantScopeError,
    );
    expect(() => assertTenantBlobPath("tenant_acme", "tenants/tenant_acme/../secret.txt")).toThrow(
      TenantScopeError,
    );
  });
});
