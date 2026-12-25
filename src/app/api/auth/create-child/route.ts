import { headers } from "next/headers";
import { CREATE_CHILD_CONTRACT } from "@/server/auth/child-accounts";
import { createChildSchema } from "@/server/auth/child-schemas";
import { createChildForParent } from "@/server/auth/child-runtime";
import { getAuth } from "@/server/auth/auth";
import { errorResponse, parseBody, toErrorResponse } from "@/server/http/bff";
import { DATABASE_UNAVAILABLE } from "@/server/http/errors";
import { bearerToken } from "@/server/oauth/http";
import { getOauthService } from "@/server/oauth/runtime";

async function requireParent(request: Request) {
  const current = getAuth();
  if (!current) {
    return errorResponse(DATABASE_UNAVAILABLE, 503);
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (session?.user.id) {
    return session.user.id;
  }
  const token = bearerToken(request);
  if (token) {
    const oauth = getOauthService();
    if (!oauth) {
      return errorResponse(DATABASE_UNAVAILABLE, 503);
    }
    const info = await oauth.userInfo(token);
    if (info.ok) {
      return info.profile.sub;
    }
  }
  return errorResponse("Sign in required", 401);
}

export async function GET(request: Request) {
  const parentUserId = await requireParent(request);
  if (parentUserId instanceof Response) {
    return parentUserId;
  }
  return Response.json(CREATE_CHILD_CONTRACT);
}

export async function POST(request: Request) {
  const parentUserId = await requireParent(request);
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
