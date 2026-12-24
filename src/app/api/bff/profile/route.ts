import { headers } from "next/headers";
import { getAuth } from "@/server/auth/auth";
import { hasDatabase } from "@/server/db/client";
import { errorResponse } from "@/server/http/bff";
import { DATABASE_UNAVAILABLE } from "@/server/http/errors";
import { getProfile } from "@/server/profile/profile-service";

export async function GET() {
  const current = getAuth();
  if (!current || !hasDatabase()) {
    return errorResponse(DATABASE_UNAVAILABLE, 503);
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    return errorResponse("Sign in required", 401);
  }
  return Response.json(await getProfile(session.user.id, session.session.authenticator ?? null));
}
