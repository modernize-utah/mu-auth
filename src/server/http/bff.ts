import "server-only";
import type * as z from "zod";
import { AccountAccessError } from "@/server/accounts/errors";
import type { AccountService } from "@/server/accounts/account-service";
import { getAccountService } from "@/server/accounts/runtime";
import type { Actor } from "@/server/auth/actor";
import { requireSessionActor } from "@/server/auth/require-session";
import { DATABASE_UNAVAILABLE, HttpError, StorageUnavailableError } from "@/server/http/errors";
import { TenantScopeError, ValidationError } from "@/server/tenancy/errors";

export type SessionActor = Actor & { userId: string };

type RouteContext<P> = { params: Promise<P> };

export function errorResponse(message: string, status: number, code?: string) {
  return Response.json(code ? { error: message, code } : { error: message }, { status });
}

export function toErrorResponse(error: unknown): Response {
  if (error instanceof TenantScopeError) {
    return errorResponse("Not found", error.status, "NOT_FOUND");
  }
  if (error instanceof HttpError) {
    return errorResponse(error.message, error.status, error.code);
  }
  if (error instanceof AccountAccessError || error instanceof ValidationError || error instanceof StorageUnavailableError) {
    return errorResponse(error.message, error.status);
  }
  throw error;
}

function parseJson(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string") {
    return undefined;
  }
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/**
 * Reads a JSON body, or a multipart body whose `config` field holds the JSON and whose optional `file` field holds an upload.
 */
export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<{ data: z.infer<S>; file?: File }> {
  let raw: unknown;
  let file: File | undefined;
  if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    raw = parseJson(form?.get("config") ?? null);
    const entry = form?.get("file");
    file = entry instanceof File && entry.size > 0 ? entry : undefined;
  } else {
    raw = await request.json().catch(() => undefined);
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new HttpError(result.error.issues[0]?.message ?? "The request was not valid.", 400, "INVALID_REQUEST");
  }
  return { data: result.data, file };
}

type SessionHandler<P> = (input: { request: Request; actor: SessionActor; params: P }) => Promise<Response>;
type AccountHandler<P> = (input: { request: Request; actor: SessionActor; accounts: AccountService; params: P }) => Promise<Response>;

export function withSessionActor<P = Record<string, never>>(handler: SessionHandler<P>) {
  return async (request: Request, context: RouteContext<P>) => {
    const actor = await requireSessionActor();
    if (actor instanceof Response) {
      return actor;
    }
    if (!actor.userId) {
      return errorResponse("Sign in required", 401);
    }
    try {
      return await handler({ request, actor: { ...actor, userId: actor.userId }, params: await context.params });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

export function withAccountActor<P = Record<string, never>>(handler: AccountHandler<P>) {
  return withSessionActor<P>(async (input) => {
    const accounts = getAccountService();
    if (!accounts) {
      return errorResponse(DATABASE_UNAVAILABLE, 503);
    }
    return handler({ ...input, accounts });
  });
}
