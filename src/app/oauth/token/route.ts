import { parseTokenRequest } from "@/server/oauth/oauth-rules";
import { getOauthService } from "@/server/oauth/runtime";

function oauthError(error: string, description: string, status = 400) {
  return Response.json(
    { error, error_description: description },
    { status, headers: { "cache-control": "no-store" } },
  );
}

async function readParams(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  const params = type.includes("application/json")
    ? new URLSearchParams()
    : new URLSearchParams(await request.text());
  if (type.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    for (const [key, value] of Object.entries(body ?? {})) {
      if (typeof value === "string") {
        params.set(key, value);
      }
    }
  }
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator > 0) {
      if (!params.get("client_id")) {
        params.set("client_id", decodeURIComponent(decoded.slice(0, separator)));
      }
      if (!params.get("client_secret")) {
        params.set("client_secret", decodeURIComponent(decoded.slice(separator + 1)));
      }
    }
  }
  return params;
}

export async function POST(request: Request) {
  const service = getOauthService();
  if (!service) {
    return oauthError("temporarily_unavailable", "Authentication is not configured", 503);
  }
  const params = await readParams(request);
  const parsed = parseTokenRequest(params);
  if (!parsed.ok) {
    return oauthError(parsed.error, parsed.description, parsed.error === "invalid_client" ? 401 : 400);
  }
  const result =
    parsed.value.grantType === "authorization_code"
      ? await service.exchangeAuthorizationCode(parsed.value)
      : await service.refresh(parsed.value);
  if (!result.ok) {
    return oauthError(result.error, result.description, result.status);
  }
  return Response.json(result.token, { headers: { "cache-control": "no-store" } });
}
