import { metric } from "@vercel/functions";
import { AccountAccessError } from "@/server/accounts/errors";
import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
import { uploadAccountImage } from "@/server/files/blob-store";
import { ValidationError } from "@/server/tenancy/errors";

type ConfigBody = {
  title: string;
  description?: string;
  imageUrl?: string | null;
  providers: string[];
  domains?: string[];
  callbacks?: string[];
  allowlist?: string[];
  rotateSecret?: boolean;
};

function failure(error: unknown) {
  if (error instanceof AccountAccessError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ValidationError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  throw error;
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

function isConfigBody(value: unknown): value is ConfigBody {
  if (!value || typeof value !== "object") {
    return false;
  }
  const body = value as ConfigBody;
  return typeof body.title === "string" && Array.isArray(body.providers);
}

async function readConfig(request: Request): Promise<{ body: ConfigBody; file?: File } | Response> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    const body = (await request.json().catch(() => null)) as unknown;
    if (!isConfigBody(body)) {
      return Response.json({ error: "invalid request" }, { status: 400 });
    }
    return { body };
  }
  const form = await request.formData();
  const raw = form.get("config");
  let parsed: unknown = null;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!isConfigBody(parsed)) {
    return Response.json({ error: "invalid request" }, { status: 400 });
  }
  const file = form.get("file");
  return {
    body: parsed,
    file: file instanceof File && file.size > 0 ? file : undefined,
  };
}

export async function GET(_request: Request, context: { params: Promise<{ accountId: string }> }) {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  const { accountId } = await context.params;
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  try {
    const account = await accounts.get(actor.userId, accountId);
    if (!account) {
      return Response.json({ error: "Account not found" }, { status: 404 });
    }
    return Response.json({ account });
  } catch (error) {
    return failure(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ accountId: string }> }) {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  const { accountId } = await context.params;
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const input = await readConfig(request);
  if (input instanceof Response) {
    return input;
  }
  const { body, file } = input;
  const startedAt = performance.now();
  try {
    const account = await accounts.update(actor.userId, accountId, {
      title: body.title,
      description: body.description ?? "",
      imageUrl: file ? null : body.imageUrl,
      resolveImageUrl: file ? () => uploadAccountImage(accountId, file) : undefined,
      providers: body.providers,
      domains: body.domains ?? [],
      callbacks: body.callbacks ?? [],
      allowlist: body.allowlist ?? [],
      rotateSecret: body.rotateSecret,
    });
    if (file) {
      const duration = performance.now() - startedAt;
      metric("account.image_upload", 1, { outcome: "success" });
      metric("account.image_upload.duration_ms", duration, { outcome: "success" });
    }
    return Response.json({ account });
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
