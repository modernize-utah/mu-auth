import {
  callbackAllowed,
  canManageAccount,
  emailAllowed,
  hostAllowed,
  normalizeCallback,
  normalizeDomain,
  preferredManagedTenantId,
} from "@/server/accounts/account-policy";
import { ValidationError } from "@/server/tenancy/errors";

describe("account policy", () => {
  it("treats owner and admin as the people who manage an account", () => {
    expect(canManageAccount("owner")).toBe(true);
    expect(canManageAccount("admin")).toBe(true);
    expect(canManageAccount("member")).toBe(false);
    expect(
      preferredManagedTenantId([
        { tenantId: "tenant_signedin", role: "member" },
        { tenantId: "tenant_created", role: "owner" },
      ]),
    ).toBe("tenant_created");
    expect(preferredManagedTenantId([{ tenantId: "tenant_signedin", role: "member" }])).toBeNull();
  });

  it("allows every email when the allowlist is empty and only listed emails otherwise", () => {
    expect(emailAllowed([], "Person@Example.org")).toBe(true);
    expect(emailAllowed(["person@example.org"], "Person@Example.org")).toBe(true);
    expect(emailAllowed(["person@example.org"], "other@example.org")).toBe(false);
  });

  it("matches a host to an approved domain and not to a lookalike suffix", () => {
    expect(hostAllowed(["example.org"], "app.example.org")).toBe(true);
    expect(hostAllowed(["example.org"], "example.org")).toBe(true);
    expect(hostAllowed(["example.org"], "example.org.evil.test")).toBe(false);
    expect(hostAllowed(["example.org"], "notexample.org")).toBe(false);
  });

  it("requires an exact registered callback whose host is approved", () => {
    const callback = normalizeCallback("https://app.example.org/callback");
    expect(callbackAllowed([callback], ["example.org"], "https://app.example.org/callback")).toBe(true);
    expect(callbackAllowed([callback], ["example.org"], "https://app.example.org/callback/extra")).toBe(false);
    expect(callbackAllowed([callback], ["other.org"], "https://app.example.org/callback")).toBe(false);
  });

  it("rejects insecure callback URLs and fragments", () => {
    expect(() => normalizeCallback("http://app.example.org/callback")).toThrow(ValidationError);
    expect(() => normalizeCallback("https://app.example.org/callback#token")).toThrow(ValidationError);
    expect(normalizeCallback("http://localhost:3000/callback").startsWith("http://localhost:3000/callback")).toBe(
      true,
    );
  });

  it("normalizes domains without a scheme or path", () => {
    expect(normalizeDomain("HTTPS://Apps.Example.org/ignored")).toBe("apps.example.org");
  });
});
