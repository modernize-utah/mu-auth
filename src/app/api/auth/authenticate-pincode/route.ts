import { headers } from "next/headers";
import { getAuth } from "@/server/auth/auth";
import { AUTHENTICATE_PINCODE_CONTRACT } from "@/server/auth/pincode";
import { authenticatePincodeForUser } from "@/server/auth/pincode-runtime";
import { pincodeSchema } from "@/server/auth/pincode-schemas";
import { errorResponse, parseBody, toErrorResponse } from "@/server/http/bff";
import { DATABASE_UNAVAILABLE } from "@/server/http/errors";
import { bearerToken } from "@/server/oauth/http";
import { getOauthService } from "@/server/oauth/runtime";

async function requireSignedInUser(request: Request) {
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
  const userId = await requireSignedInUser(request);
  if (userId instanceof Response) {
    return userId;
  }
  return Response.json(AUTHENTICATE_PINCODE_CONTRACT);
}

export async function POST(request: Request) {
  const userId = await requireSignedInUser(request);
  if (userId instanceof Response) {
    return userId;
  }
  try {
    const { data } = await parseBody(request, pincodeSchema);
    return Response.json(await authenticatePincodeForUser(userId, data));
  } catch (error) {
    return toErrorResponse(error);
  }
}
