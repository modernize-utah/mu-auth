import { createHash, createPrivateKey, createPublicKey, sign, verify, type JsonWebKey } from "node:crypto";
import { appleKeyConfigured } from "@/lib/auth-providers";
import { APPLE_PLACEHOLDER_NAME } from "@/lib/identity";

type Env = Record<string, string | undefined>;

export const APPLE_ISSUER = "https://appleid.apple.com";
const SECRET_TTL_SECONDS = 24 * 60 * 60;
const SECRET_RENEW_SECONDS = 60 * 60;

let cached: { fingerprint: string; secret: string; expiresAt: number } | null = null;

function encode(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** Returns a short-lived ES256 client secret for Sign in with Apple, renewing it before it expires. */
export function appleClientSecret(env: Env = process.env, now = Date.now()): string {
  if (!appleKeyConfigured(env)) {
    return env.APPLE_CLIENT_SECRET ?? "";
  }
  const seconds = Math.floor(now / 1000);
  const pem = (env.APPLE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  const fingerprint = createHash("sha256").update([env.APPLE_CLIENT_ID, env.APPLE_TEAM_ID, env.APPLE_KEY_ID, pem].join("|")).digest("hex");
  if (cached && cached.fingerprint === fingerprint && cached.expiresAt - seconds > SECRET_RENEW_SECONDS) {
    return cached.secret;
  }
  const expiresAt = seconds + SECRET_TTL_SECONDS;
  const unsigned = `${encode({ alg: "ES256", kid: env.APPLE_KEY_ID })}.${encode({
    iss: env.APPLE_TEAM_ID,
    iat: seconds,
    exp: expiresAt,
    aud: APPLE_ISSUER,
    sub: env.APPLE_CLIENT_ID,
  })}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key: createPrivateKey(pem), dsaEncoding: "ieee-p1363" });
  cached = { fingerprint, expiresAt, secret: `${unsigned}.${signature.toString("base64url")}` };
  return cached.secret;
}

/** Fills in what Apple left out so the person is never asked for it afterwards. */
export function appleProfile(profile: { sub?: string; name?: string; email?: string }) {
  const name = profile.name?.trim().slice(0, 80) || APPLE_PLACEHOLDER_NAME;
  if (profile.email) {
    return { name };
  }
  const id = createHash("sha256").update(profile.sub ?? "").digest("hex").slice(0, 32);
  return { name, email: `${id}@apple.accounts.invalid`, emailVerified: false };
}

export async function revokeAppleToken(token: string, env: Env = process.env, send: typeof fetch = fetch): Promise<void> {
  const response = await send(`${APPLE_ISSUER}/auth/revoke`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.APPLE_CLIENT_ID ?? "",
      client_secret: appleClientSecret(env),
      token,
      token_type_hint: "refresh_token",
    }).toString(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Apple token revocation failed with ${response.status}`);
  }
}

export type AppleEvent = {
  type: "consent-revoked" | "account-deleted" | "email-disabled" | "email-enabled";
  sub: string;
};

type AppleJwk = JsonWebKey & { kid?: string };

function decode<T>(part: string): T {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as T;
}

export async function fetchAppleKeys(): Promise<AppleJwk[]> {
  const response = await fetch(`${APPLE_ISSUER}/auth/keys`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) {
    throw new Error("Apple keys are unavailable");
  }
  return ((await response.json()) as { keys: AppleJwk[] }).keys;
}

/** Verifies a server-to-server notification signed by Apple. */
export async function readAppleEvent(
  payload: string,
  audience: string,
  loadKeys: () => Promise<AppleJwk[]> = fetchAppleKeys,
): Promise<AppleEvent | "ignored" | null> {
  const [header, body, signature] = payload.split(".");
  if (!header || !body || !signature || !audience) {
    return null;
  }
  const keys = await loadKeys();
  try {
    const { alg, kid } = decode<{ alg?: string; kid?: string }>(header);
    const jwk = keys.find((key) => key.kid === kid);
    if (alg !== "RS256" || !jwk) {
      return null;
    }
    const key = createPublicKey({ key: jwk, format: "jwk" });
    if (!verify("RSA-SHA256", Buffer.from(`${header}.${body}`), key, Buffer.from(signature, "base64url"))) {
      return null;
    }
    const claims = decode<{ iss?: string; aud?: string; events?: string | { type?: string; sub?: string } }>(body);
    if (claims.iss !== APPLE_ISSUER || claims.aud !== audience || !claims.events) {
      return null;
    }
    const event = (typeof claims.events === "string" ? JSON.parse(claims.events) : claims.events) as { type?: string; sub?: string };
    if (!event.sub) {
      return null;
    }
    const type = event.type === "account-delete" ? "account-deleted" : event.type;
    if (type === "consent-revoked" || type === "account-deleted" || type === "email-disabled" || type === "email-enabled") {
      return { type, sub: event.sub };
    }
    return "ignored";
  } catch {
    return null;
  }
}
