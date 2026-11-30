import { getOauthService } from "@/server/oauth/runtime";

export async function GET(request: Request) {
  const service = getOauthService();
  if (!service) {
    return Response.json({ error: "temporarily_unavailable" }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return Response.json({ error: "invalid_token", error_description: "Bearer token is required" }, { status: 401 });
  }
  const result = await service.userInfo(token);
  if (!result.ok) {
    return Response.json(
      { error: result.error, error_description: result.description },
      { status: result.status, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(result.profile, { headers: { "cache-control": "no-store" } });
}
