import { metric } from "@vercel/functions";
import { AccountAccessError } from "@/server/accounts/errors";
import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
import { uploadAccountImage } from "@/server/files/blob-store";
import { ValidationError } from "@/server/tenancy/errors";

function failure(error: unknown) {
  if (error instanceof AccountAccessError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ValidationError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  throw error;
}

export async function GET() {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  return Response.json({ accounts: await accounts.list(actor.userId) });
}

type CreateInput = {
  title: string;
  slug: string;
  description?: string;
  imageUrl?: string | null;
  file?: File;
};

function textField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

async function readCreateInput(request: Request): Promise<CreateInput | Response> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const title = textField(form.get("title"));
    const slug = textField(form.get("slug"));
    if (!title || !slug) {
      return Response.json({ error: "Title and slug are required" }, { status: 400 });
    }
    const file = form.get("file");
    return {
      title,
      slug,
      description: textField(form.get("description")),
      file: file instanceof File && file.size > 0 ? file : undefined,
    };
  }
  const body = (await request.json().catch(() => null)) as {
    title?: string;
    slug?: string;
    description?: string;
    imageUrl?: string | null;
  } | null;
  if (!body?.title || !body.slug) {
    return Response.json({ error: "Title and slug are required" }, { status: 400 });
  }
  return {
    title: body.title,
    slug: body.slug,
    description: body.description,
    imageUrl: body.imageUrl,
  };
}

function uploadOutcome(error: unknown): "invalid" | "unconfigured" | "error" {
  if (error instanceof ValidationError) {
    return "invalid";
  }
  if (error instanceof Error && error.message === "Blob storage is not configured") {
    return "unconfigured";
  }
  return "error";
}

export async function POST(request: Request) {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const input = await readCreateInput(request);
  if (input instanceof Response) {
    return input;
  }
  const startedAt = performance.now();
  const file = input.file;
  try {
    const account = await accounts.create(actor.userId, {
      title: input.title,
      slug: input.slug,
      description: input.description,
      imageUrl: input.imageUrl,
      resolveImageUrl: file ? (accountId) => uploadAccountImage(accountId, file) : undefined,
    });
    if (file) {
      const duration = performance.now() - startedAt;
      metric("account.image_upload", 1, { outcome: "success" });
      metric("account.image_upload.duration_ms", duration, { outcome: "success" });
    }
    return Response.json({ account }, { status: 201 });
  } catch (error) {
    if (file) {
      const outcome = uploadOutcome(error);
      metric("account.image_upload", 1, { outcome });
      metric("account.image_upload.duration_ms", performance.now() - startedAt, { outcome });
    }
    if (error instanceof Error && error.message === "Blob storage is not configured") {
      return Response.json({ error: error.message }, { status: 503 });
    }
    return failure(error);
  }
}
