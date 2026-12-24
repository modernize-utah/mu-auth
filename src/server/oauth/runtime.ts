import "server-only";
import { createOauthService } from "@/server/oauth/oauth-service";
import { createOauthRepository } from "@/server/oauth/oauth-repository";
import { hasDatabase } from "@/server/db/client";

export function oauthIssuer() {
  return (process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function getOauthService() {
  if (!hasDatabase() || !process.env.BETTER_AUTH_SECRET) {
    return null;
  }
  return createOauthService(createOauthRepository(), {
    secret: process.env.BETTER_AUTH_SECRET,
    issuer: oauthIssuer(),
  });
}

export function discoveryDocument(issuer = oauthIssuer()) {
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    userinfo_endpoint: `${issuer}/oauth/userinfo`,
    revocation_endpoint: `${issuer}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    scopes_supported: ["openid", "profile", "email"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["HS256"],
  };
}
