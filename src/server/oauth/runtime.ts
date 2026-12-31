import "server-only";
import { MFA_ACR } from "@/lib/auth-strength";
import { createOauthService } from "@/server/oauth/oauth-service";
import { createOauthRepository } from "@/server/oauth/oauth-repository";
import { generateSigningKey, type PublicJwk, type SigningKey } from "@/server/oauth/jwt";
import { ACCOUNT_SCOPE } from "@/server/oauth/oauth-rules";
import { seal, unseal } from "@/server/oauth/seal";
import { getPrisma, hasDatabase } from "@/server/db/client";

const SIGNING_KEY_ROW = "primary";
const globalForKey = globalThis as unknown as { oauthSigningKey?: Promise<SigningKey> };

export function oauthIssuer() {
  return (process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

async function loadSigningKey(secret: string): Promise<SigningKey> {
  const prisma = getPrisma();
  let row = await prisma.oauthSigningKey.findFirst({ where: { id: SIGNING_KEY_ROW } });
  if (!row) {
    const created = generateSigningKey();
    await prisma.oauthSigningKey.createMany({
      data: [{ id: SIGNING_KEY_ROW, publicJwk: JSON.stringify(created.publicJwk), privateKey: seal(created.privateKey, secret) }],
      skipDuplicates: true,
    });
    row = await prisma.oauthSigningKey.findFirstOrThrow({ where: { id: SIGNING_KEY_ROW } });
  }
  const publicJwk = JSON.parse(row.publicJwk) as PublicJwk;
  return { kid: publicJwk.kid, publicJwk, privateKey: unseal(row.privateKey, secret) };
}

export function oauthSigningKey(): Promise<SigningKey> {
  globalForKey.oauthSigningKey ??= loadSigningKey(process.env.BETTER_AUTH_SECRET ?? "").catch((error: unknown) => {
    globalForKey.oauthSigningKey = undefined;
    throw error;
  });
  return globalForKey.oauthSigningKey;
}

export function getOauthService() {
  if (!hasDatabase() || !process.env.BETTER_AUTH_SECRET) {
    return null;
  }
  return createOauthService(createOauthRepository(), {
    secret: process.env.BETTER_AUTH_SECRET,
    issuer: oauthIssuer(),
    signingKey: oauthSigningKey,
  });
}

export function discoveryDocument(issuer = oauthIssuer()) {
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    userinfo_endpoint: `${issuer}/oauth/userinfo`,
    revocation_endpoint: `${issuer}/oauth/revoke`,
    end_session_endpoint: `${issuer}/oauth/logout`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    scopes_supported: ["openid", "profile", "email", ACCOUNT_SCOPE],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256", "HS256"],
    prompt_values_supported: ["login", "create"],
    acr_values_supported: [MFA_ACR],
    authorization_response_iss_parameter_supported: true,
    claims_supported: ["sub", "iss", "aud", "exp", "iat", "nonce", "name", "email", "email_verified", "amr", "acr", "auth_time", "child_account", "authenticator"],
    account_management_uri: `${issuer}/account`,
  };
}
