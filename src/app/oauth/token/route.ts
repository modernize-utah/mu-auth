import { oauthError, oauthJson, oauthUnavailable, readTokenParams } from "@/server/oauth/http";
import { parseTokenRequest } from "@/server/oauth/oauth-rules";
import { getOauthService } from "@/server/oauth/runtime";
import { runPrivacyTasksSoon } from "@/server/privacy/task-runtime";

export async function POST(request: Request) {
  const service = getOauthService();
  if (!service) {
    return oauthUnavailable();
  }
  const parsed = parseTokenRequest(await readTokenParams(request));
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
  runPrivacyTasksSoon();
  return oauthJson(result.token);
}
