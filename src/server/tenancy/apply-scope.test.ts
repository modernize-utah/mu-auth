import { applyScope } from "@/server/tenancy/apply-scope";
import { TenantScopeError } from "@/server/tenancy/errors";

const tenant = { type: "tenant", tenantId: "tenant_acme" } as const;

describe("applyScope", () => {
  it("forces the active tenant onto reads and writes", () => {
    expect(applyScope(tenant, "Note", "findMany", { where: { title: "Hello" } }).where).toEqual({
      AND: [{ title: "Hello" }, { tenantId: "tenant_acme" }],
    });

    expect(applyScope(tenant, "Note", "create", { data: { title: "Hello" } }).data).toEqual({
      title: "Hello",
      tenantId: "tenant_acme",
    });
  });

  it("rejects a query that names a different tenant", () => {
    expect(() =>
      applyScope(tenant, "Note", "findMany", { where: { tenantId: "tenant_other" } }),
    ).toThrow(TenantScopeError);
  });

  it("rejects unique lookups that cannot carry a tenant filter", () => {
    expect(() => applyScope(tenant, "Note", "findUnique", { where: { id: "note_1" } })).toThrow(
      TenantScopeError,
    );
    expect(() => applyScope(tenant, "Note", "update", { where: { id: "note_1" } })).toThrow(
      TenantScopeError,
    );
  });

  it("limits a public slug lookup to brand fields", () => {
    const scoped = applyScope({ type: "slug", slug: "acme" }, "Tenant", "findFirst", {});
    expect(scoped.where).toEqual({ AND: [{}, { slug: "acme" }] });
    expect(scoped.select).toEqual({
      id: true,
      slug: true,
      name: true,
      description: true,
      clientId: true,
      brandPrimary: true,
      brandPrimaryForeground: true,
      logoUrl: true,
      radius: true,
    });
  });

  it("refuses to use a slug lookup for notes", () => {
    expect(() => applyScope({ type: "slug", slug: "acme" }, "Note", "findMany", {})).toThrow(
      TenantScopeError,
    );
  });

  it("limits API key lookup to the presented hash", () => {
    const hash = "a".repeat(64);
    const scoped = applyScope({ type: "api-key", hash }, "ApiKey", "findFirst", {});
    expect(scoped.where).toEqual({ AND: [{}, { hash, revokedAt: null }] });
  });

  it("requires provisioned ids to match the scope", () => {
    expect(() =>
      applyScope({ type: "provision", tenantId: "tenant_acme" }, "Tenant", "create", {
        data: { id: "tenant_other", slug: "acme" },
      }),
    ).toThrow(TenantScopeError);
  });

  it("hides the client secret on a public client lookup", () => {
    const scoped = applyScope(
      { type: "client", clientId: "muc_clockedinclientid1", includeSecret: false },
      "Tenant",
      "findFirst",
      {},
    );
    expect(scoped.where).toEqual({ AND: [{}, { clientId: "muc_clockedinclientid1" }] });
    expect(scoped.select).toMatchObject({ clientId: true });
    expect(scoped.select).not.toHaveProperty("clientSecretHash");
    expect(() =>
      applyScope(
        { type: "client", clientId: "muc_clockedinclientid1", includeSecret: false },
        "Note",
        "findMany",
        {},
      ),
    ).toThrow(TenantScopeError);
  });

  it("limits a user lookup to that user's memberships", () => {
    const scoped = applyScope({ type: "user", userId: "user_abc123" }, "Membership", "findFirst", {});
    expect(scoped.where).toEqual({ AND: [{}, { userId: "user_abc123" }] });
    expect(() => applyScope({ type: "user", userId: "user_abc123" }, "Note", "findMany", {})).toThrow(
      TenantScopeError,
    );
  });
});
