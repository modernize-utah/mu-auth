import { oauthError, oauthUnavailable } from "@/server/oauth/http";
import { getOauthService } from "@/server/oauth/runtime";

export async function POST(request: Request) {
  const service = getOauthService();
  if (!service) {
    return oauthUnavailable();
  }
  const params = new URLSearchParams(await request.text());
  const token = params.get("token") ?? "";
  const clientId = params.get("client_id") ?? "";
  if (!token || !clientId) {
    return oauthError("invalid_request", "token and client_id are required");
  }
  const result = await service.revoke(token, clientId, params.get("client_secret"));
  if (!result.ok) {
    return oauthError(result.error, result.description, result.status);
  }
  return new Response(null, { status: 200, headers: { "cache-control": "no-store" } });
}
