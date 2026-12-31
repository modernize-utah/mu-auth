import { signOutAndRedirect } from "@/server/auth/browser-sign-out";
import { oauthError, oauthUnavailable } from "@/server/oauth/http";
import { getOauthService } from "@/server/oauth/runtime";

export async function POST(request: Request) {
  const service = getOauthService();
  if (!service) {
    return oauthUnavailable();
  }
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return oauthError("invalid_request", "Logout must be confirmed on this site", 403);
  }
  const form = await request.formData();
  const read = (name: string) => String(form.get(name) ?? "") || null;
  const destination = await service.logoutRedirect({
    clientId: read("client_id"),
    idTokenHint: read("id_token_hint"),
    redirectUri: read("post_logout_redirect_uri"),
    state: read("state"),
  });
  return signOutAndRedirect(request, destination ?? new URL("/", request.url).href);
}
