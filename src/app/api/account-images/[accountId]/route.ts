import { get } from "@vercel/blob";
import { metric } from "@vercel/functions";
import { privateBlobPathname } from "@/lib/account-image";
import { readPublicAccountImage } from "@/server/accounts/account-repository";
import { hasDatabase } from "@/server/db/client";
import { TenantScopeError } from "@/server/tenancy/errors";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function recordRead(outcome: "success" | "missing" | "error", startedAt: number) {
  metric("account.image_read", 1, { outcome });
  metric("account.image_read.duration_ms", performance.now() - startedAt, { outcome });
}

export async function GET(_request: Request, context: { params: Promise<{ accountId: string }> }) {
  const startedAt = performance.now();
  const { accountId } = await context.params;
  if (!hasDatabase()) {
    recordRead("missing", startedAt);
    return new Response(null, { status: 404 });
  }
  try {
    const imageUrl = await readPublicAccountImage(accountId);
    const pathname = imageUrl ? privateBlobPathname(imageUrl, accountId) : null;
    if (!pathname) {
      recordRead("missing", startedAt);
      return new Response(null, { status: 404 });
    }
    const result = await get(pathname, { access: "private" });
    if (result?.statusCode !== 200 || !result.stream || !IMAGE_TYPES.has(result.blob.contentType)) {
      recordRead("missing", startedAt);
      return new Response(null, { status: 404 });
    }
    recordRead("success", startedAt);
    return new Response(result.stream, {
      headers: {
        "content-type": result.blob.contentType,
        "content-length": String(result.blob.size),
        "cache-control": "public, max-age=300",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof TenantScopeError) {
      recordRead("missing", startedAt);
      return new Response(null, { status: 404 });
    }
    recordRead("error", startedAt);
    return new Response(null, { status: 404 });
  }
}
