import {
  ACCOUNT_IMAGE_ERROR,
  ACCOUNT_IMAGE_MAX_BYTES,
  accountImageSrc,
  privateBlobPathname,
  publicBlobPathname,
  validateAccountImageFile,
} from "@/lib/account-image";

const accountId = "tenant_clockedin";
const privateBlobUrl = `https://store.private.blob.vercel-storage.com/tenants/${accountId}/logo.png`;
const publicBlobUrl = `https://store.public.blob.vercel-storage.com/tenants/${accountId}/logo.png`;

describe("validateAccountImageFile", () => {
  it("accepts supported images up to 2 MB", () => {
    expect(validateAccountImageFile({ type: "image/webp", size: ACCOUNT_IMAGE_MAX_BYTES })).toBeNull();
  });

  it.each([
    { type: "image/svg+xml", size: 10 },
    { type: "image/png", size: 0 },
    { type: "image/png", size: ACCOUNT_IMAGE_MAX_BYTES + 1 },
  ])("rejects %p", (file) => {
    expect(validateAccountImageFile(file)).toBe(ACCOUNT_IMAGE_ERROR);
  });
});

describe("account image urls", () => {
  it("keeps an external https image, uses a public blob directly, and rewrites a private blob", () => {
    expect(accountImageSrc("https://cdn.example.com/logo.png", accountId)).toBe("https://cdn.example.com/logo.png");
    expect(accountImageSrc(publicBlobUrl, accountId)).toBe(publicBlobUrl);
    expect(accountImageSrc(privateBlobUrl, accountId)).toBe(
      `/api/account-images/${accountId}?v=${encodeURIComponent(`tenants/${accountId}/logo.png`)}`,
    );
    expect(accountImageSrc("http://cdn.example.com/logo.png", accountId)).toBeNull();
    expect(accountImageSrc(null, accountId)).toBeNull();
  });

  it("only accepts a blob path stored for that account", () => {
    expect(publicBlobPathname(publicBlobUrl, accountId)).toBe(`tenants/${accountId}/logo.png`);
    expect(publicBlobPathname(privateBlobUrl, accountId)).toBeNull();
    expect(privateBlobPathname(privateBlobUrl, accountId)).toBe(`tenants/${accountId}/logo.png`);
    expect(privateBlobPathname(publicBlobUrl, accountId)).toBeNull();
    expect(privateBlobPathname(privateBlobUrl, "tenant_otheracct")).toBeNull();
    expect(
      publicBlobPathname(
        `https://store.public.blob.vercel-storage.com/tenants/${accountId}/../secret.png`,
        accountId,
      ),
    ).toBeNull();
    expect(privateBlobPathname("https://blob.vercel-storage.com.evil.test/tenants/tenant_clockedin/logo.png", accountId)).toBeNull();
    expect(publicBlobPathname("https://public.blob.vercel-storage.com.evil.test/tenants/tenant_clockedin/logo.png", accountId)).toBeNull();
  });
});
