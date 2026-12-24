import type { SessionsResponse } from "@/lib/bff-types";
import { hasDatabase } from "@/server/db/client";
import { errorResponse, parseBody, withSessionActor } from "@/server/http/bff";
import { DATABASE_UNAVAILABLE } from "@/server/http/errors";
import { listPortalSessionsWithTitles, revokePortalSession } from "@/server/sessions/portal-sessions";
import { revokeSessionSchema } from "@/server/sessions/schemas";

export const GET = withSessionActor(async ({ actor }) => {
  if (!hasDatabase()) {
    return errorResponse(DATABASE_UNAVAILABLE, 503);
  }
  return Response.json({ sessions: await listPortalSessionsWithTitles(actor.userId) } satisfies SessionsResponse);
});

export const POST = withSessionActor(async ({ request, actor }) => {
  const { data } = await parseBody(request, revokeSessionSchema);
  await revokePortalSession(actor.userId, data.sessionId);
  return new Response(null, { status: 204 });
});
