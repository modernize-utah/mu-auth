import { getOauthService } from "@/server/oauth/runtime";

export async function POST(request: Request) {
  const service = getOauthService();
  if (!service) {
    return Response.json({ error: "temporarily_unavailable" }, { status: 503 });
  }
  const params = new URLSearchParams(await request.text());
  const token = params.get("token") ?? "";
  const clientId = params.get("client_id") ?? "";
  const clientSecret = params.get("client_secret");
  if (!token || !clientId) {
    return Response.json({ error: "invalid_request", error_description: "token and client_id are required" }, { status: 400 });
  }
  const result = await service.revoke(token, clientId, clientSecret);
  if (!result.ok) {
    return Response.json({ error: result.error, error_description: result.description }, { status: result.status });
  }
  return new Response(null, { status: 200 });
}
