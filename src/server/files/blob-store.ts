import { put } from "@vercel/blob";
import { assertTenantBlobPath, tenantBlobPath } from "@/server/files/blob-path";

export async function uploadTenantFile(tenantId: string, file: File) {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
    throw new Error("Blob storage is not configured");
  }
  const pathname = tenantBlobPath(tenantId, file.name);
  assertTenantBlobPath(tenantId, pathname);
  const blob = await put(pathname, file, {
    access: "private",
    contentType: file.type || "application/octet-stream",
  });
  assertTenantBlobPath(tenantId, blob.pathname);
  return {
    pathname: blob.pathname,
    contentType: file.type || "application/octet-stream",
    size: file.size,
  };
}
