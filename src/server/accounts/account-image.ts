import { ACCOUNT_IMAGE_ERROR, ACCOUNT_IMAGE_MAX_BYTES } from "@/lib/account-image";
import { ValidationError } from "@/server/tenancy/errors";

export type AccountImageKind = {
  extension: "png" | "jpg" | "webp" | "gif";
  contentType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
};

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.byteLength < signature.length) {
    return false;
  }
  return signature.every((byte, index) => bytes[index] === byte);
}

export function inspectAccountImage(bytes: Uint8Array): AccountImageKind {
  if (bytes.byteLength === 0 || bytes.byteLength > ACCOUNT_IMAGE_MAX_BYTES) {
    throw new ValidationError(ACCOUNT_IMAGE_ERROR);
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { extension: "png", contentType: "image/png" };
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { extension: "jpg", contentType: "image/jpeg" };
  }
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) || startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])) {
    return { extension: "gif", contentType: "image/gif" };
  }
  if (
    bytes.byteLength >= 12 &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { extension: "webp", contentType: "image/webp" };
  }
  throw new ValidationError(ACCOUNT_IMAGE_ERROR);
}
