import "server-only";
import { put } from "@vercel/blob";
import { publicBlobPathname } from "@/lib/account-image";
import { inspectAccountImage } from "@/server/accounts/account-image";
import { StorageUnavailableError } from "@/server/http/errors";
import { assertTenantBlobPath, tenantBlobPath } from "@/server/files/blob-path";
import { ValidationError } from "@/server/tenancy/errors";

export async function uploadAccountImage(accountId: string, file: File): Promise<string> {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
    throw new StorageUnavailableError();
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = inspectAccountImage(bytes);
  const pathname = tenantBlobPath(accountId, `logo.${image.extension}`);
  assertTenantBlobPath(accountId, pathname);
  const blob = await put(pathname, new Blob([bytes], { type: image.contentType }), {
    access: "public",
    addRandomSuffix: false,
    contentType: image.contentType,
  });
  assertTenantBlobPath(accountId, blob.pathname);
  if (!publicBlobPathname(blob.url, accountId)) {
    throw new ValidationError("Uploaded image could not be stored");
  }
  return blob.url;
}
