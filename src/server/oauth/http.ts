const NO_STORE = { "cache-control": "no-store" };

export function oauthError(error: string, description: string, status = 400) {
  return Response.json({ error, error_description: description }, { status, headers: NO_STORE });
}

export function oauthJson(body: unknown) {
  return Response.json(body, { headers: NO_STORE });
}

/**
 * Collects token endpoint parameters from a form or JSON body, plus client credentials from HTTP Basic auth.
 */
export async function readTokenParams(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  const params = new URLSearchParams();
  if (type.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    for (const [key, value] of Object.entries(body ?? {})) {
      if (typeof value === "string") {
        params.set(key, value);
      }
    }
  } else {
    for (const [key, value] of new URLSearchParams(await request.text())) {
      params.set(key, value);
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

export function bearerToken(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export function oauthUnavailable() {
  return oauthError("temporarily_unavailable", "Authentication is not configured", 503);
}
