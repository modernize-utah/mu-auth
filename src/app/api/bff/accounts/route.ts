import { AccountAccessError } from "@/server/accounts/errors";
import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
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

export async function POST(request: Request) {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as {
    title?: string;
    slug?: string;
    description?: string;
  } | null;
  if (!body?.title || !body.slug) {
    return Response.json({ error: "Title and slug are required" }, { status: 400 });
  }
  try {
    const account = await accounts.create(actor.userId, {
      title: body.title,
      slug: body.slug,
      description: body.description,
    });
    return Response.json({ account }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
