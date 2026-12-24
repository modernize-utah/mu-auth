export const ACCOUNT_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const ACCOUNT_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const ACCOUNT_IMAGE_ACCEPT = ACCOUNT_IMAGE_TYPES.join(",");
export const ACCOUNT_IMAGE_ERROR = "Image must be a PNG, JPEG, WebP, or GIF under 2 MB";
export const ACCOUNT_IMAGE_URL_ERROR = "Image URL must be an https URL";

export type AccountImageType = (typeof ACCOUNT_IMAGE_TYPES)[number];

export function isAccountImageType(value: string): value is AccountImageType {
  return (ACCOUNT_IMAGE_TYPES as readonly string[]).includes(value);
}

export function validateAccountImageFile(file: { type: string; size: number }): string | null {
  if (!isAccountImageType(file.type) || file.size === 0 || file.size > ACCOUNT_IMAGE_MAX_BYTES) {
    return ACCOUNT_IMAGE_ERROR;
  }
  return null;
}

const TENANT_ID = /^[a-zA-Z0-9_-]{8,64}$/;
const PRIVATE_BLOB_HOST = ".private.blob.vercel-storage.com";
const PUBLIC_BLOB_HOST = ".public.blob.vercel-storage.com";

export function isHttpsImageUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function blobPathname(imageUrl: string, accountId: string, hostSuffix: string): string | null {
  if (!TENANT_ID.test(accountId) || !isHttpsImageUrl(imageUrl)) {
    return null;
  }
  const url = new URL(imageUrl.trim());
  if (!url.hostname.endsWith(hostSuffix)) {
    return null;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  } catch {
    return null;
  }
  if (!pathname || pathname.includes("..") || pathname.includes("\\") || pathname.includes("\0")) {
    return null;
  }
  const prefix = `tenants/${accountId}/`;
  if (!pathname.startsWith(prefix)) {
    return null;
  }
  return pathname;
}

export function privateBlobPathname(imageUrl: string, accountId: string): string | null {
  return blobPathname(imageUrl, accountId, PRIVATE_BLOB_HOST);
}

export function publicBlobPathname(imageUrl: string, accountId: string): string | null {
  return blobPathname(imageUrl, accountId, PUBLIC_BLOB_HOST);
}

export function accountImageSrc(imageUrl: string | null | undefined, accountId: string): string | null {
  if (!imageUrl) {
    return null;
  }
  const pathname = privateBlobPathname(imageUrl, accountId);
  if (pathname) {
    return `/api/account-images/${encodeURIComponent(accountId)}?v=${encodeURIComponent(pathname)}`;
  }
  if (!isHttpsImageUrl(imageUrl)) {
    return null;
  }
  return new URL(imageUrl.trim()).toString();
}
