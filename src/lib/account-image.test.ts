import { accountImageSrc, privateBlobPathname } from "@/lib/account-image";

const accountId = "tenant_clockedin";
const blobUrl = `https://store.private.blob.vercel-storage.com/tenants/${accountId}/logo.png`;

describe("account image urls", () => {
  it("keeps an external https image and rewrites a private blob to the account route", () => {
    expect(accountImageSrc("https://cdn.example.com/logo.png", accountId)).toBe("https://cdn.example.com/logo.png");
    expect(accountImageSrc(blobUrl, accountId)).toBe(
      `/api/account-images/${accountId}?v=${encodeURIComponent(`tenants/${accountId}/logo.png`)}`,
    );
    expect(accountImageSrc("http://cdn.example.com/logo.png", accountId)).toBeNull();
    expect(accountImageSrc(null, accountId)).toBeNull();
  });

  it("only accepts a blob path stored for that account", () => {
    expect(privateBlobPathname(blobUrl, accountId)).toBe(`tenants/${accountId}/logo.png`);
    expect(privateBlobPathname(blobUrl, "tenant_otheracct")).toBeNull();
    expect(
      privateBlobPathname(
        `https://store.private.blob.vercel-storage.com/tenants/${accountId}/../secret.png`,
        accountId,
      ),
    ).toBeNull();
    expect(privateBlobPathname("https://blob.vercel-storage.com.evil.test/tenants/tenant_clockedin/logo.png", accountId)).toBeNull();
  });
});
