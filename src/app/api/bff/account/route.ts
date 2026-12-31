import { metric } from "@vercel/functions";
import { appendExpiredAuthCookies } from "@/lib/embedded-session";
import { errorResponse, parseBody, toErrorResponse } from "@/server/http/bff";
import { accountActionSchema, performAccountAction } from "@/server/profile/account-overview";
import { accountActionStore, getAccountOverview, readLiveSession } from "@/server/profile/account-overview-runtime";

export async function GET() {
  const session = await readLiveSession();
  const overview = session ? await getAccountOverview(session.userId, session.authTime) : null;
  return overview ? Response.json(overview) : errorResponse("Sign in required", 401);
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return errorResponse("Forbidden", 403);
  }
  const session = await readLiveSession();
  if (!session) {
    return errorResponse("Sign in required", 401);
  }
  try {
    const { data } = await parseBody(request, accountActionSchema);
    const result = await performAccountAction(accountActionStore, session, data);
    metric("account.action", 1, { action: data.action });
    const response = Response.json(result);
    if (result.signedOut) {
      appendExpiredAuthCookies(response.headers, process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL);
    }
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
