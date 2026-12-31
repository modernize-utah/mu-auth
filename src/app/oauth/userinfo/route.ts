import { bearerToken, oauthError, oauthJson, oauthUnavailable } from "@/server/oauth/http";
import { getOauthService } from "@/server/oauth/runtime";

export async function GET(request: Request) {
  const service = getOauthService();
  if (!service) {
    return oauthUnavailable();
  }
  const token = bearerToken(request);
  if (!token) {
    return oauthError("invalid_token", "Bearer token is required", 401);
  }
  const result = await service.userInfo(token, { profileOnly: true });
  if (!result.ok) {
    return oauthError(result.error, result.description, result.status);
  }
  return oauthJson(result.profile);
}
