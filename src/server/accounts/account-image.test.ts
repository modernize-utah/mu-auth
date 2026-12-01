import { ACCOUNT_IMAGE_ERROR, ACCOUNT_IMAGE_MAX_BYTES } from "@/lib/account-image";
import { inspectAccountImage } from "@/server/accounts/account-image";
import { ValidationError } from "@/server/tenancy/errors";

describe("account image bytes", () => {
  it("recognizes png, jpeg, gif, and webp signatures", () => {
    expect(inspectAccountImage(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)).contentType).toBe("image/png");
    expect(inspectAccountImage(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)).extension).toBe("jpg");
    expect(inspectAccountImage(Uint8Array.of(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)).contentType).toBe("image/gif");
    const webp = new Uint8Array(12);
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(inspectAccountImage(webp).contentType).toBe("image/webp");
  });

  it("rejects other files and images over the size limit", () => {
    expect(() => inspectAccountImage(Uint8Array.of(0x3c, 0x73, 0x76, 0x67))).toThrow(ValidationError);
    expect(() => inspectAccountImage(Uint8Array.of(0x3c, 0x73, 0x76, 0x67))).toThrow(ACCOUNT_IMAGE_ERROR);
    expect(() => inspectAccountImage(new Uint8Array(ACCOUNT_IMAGE_MAX_BYTES + 1))).toThrow(ACCOUNT_IMAGE_ERROR);
  });
});
