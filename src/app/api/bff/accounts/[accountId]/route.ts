import { AccountAccessError } from "@/server/accounts/errors";
import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
import { ValidationError } from "@/server/tenancy/errors";

type ConfigBody = {
  title?: string;
  description?: string;
  imageUrl?: string | null;
  providers?: string[];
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
  const body = (await request.json().catch(() => null)) as ConfigBody | null;
  if (!body?.title || !Array.isArray(body.providers)) {
    return Response.json({ error: "invalid request" }, { status: 400 });
  }
  try {
    const account = await accounts.update(actor.userId, accountId, {
      title: body.title,
      description: body.description ?? "",
      imageUrl: body.imageUrl,
      providers: body.providers,
      domains: body.domains ?? [],
      callbacks: body.callbacks ?? [],
      allowlist: body.allowlist ?? [],
      rotateSecret: body.rotateSecret,
    });
    return Response.json({ account });
  } catch (error) {
    return failure(error);
  }
}
