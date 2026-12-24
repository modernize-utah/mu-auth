import { headers } from "next/headers";
import { CREATE_CHILD_CONTRACT } from "@/server/auth/child-accounts";
import { createChildSchema } from "@/server/auth/child-schemas";
import { createChildForParent } from "@/server/auth/child-runtime";
import { getAuth } from "@/server/auth/auth";
import { errorResponse, parseBody, toErrorResponse } from "@/server/http/bff";
import { DATABASE_UNAVAILABLE } from "@/server/http/errors";

async function requireParentSession() {
  const current = getAuth();
  if (!current) {
    return errorResponse(DATABASE_UNAVAILABLE, 503);
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session?.user.id) {
    return errorResponse("Sign in required", 401);
  }
  return session.user.id;
}

export async function GET(_request: Request) {
  const parentUserId = await requireParentSession();
  if (parentUserId instanceof Response) {
    return parentUserId;
  }
  return Response.json(CREATE_CHILD_CONTRACT);
}

export async function POST(request: Request) {
  const parentUserId = await requireParentSession();
  if (parentUserId instanceof Response) {
    return parentUserId;
  }
  try {
    const { data } = await parseBody(request, createChildSchema);
    const child = await createChildForParent(parentUserId, data);
    return Response.json({ child }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
