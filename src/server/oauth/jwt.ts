import { createHmac, createPublicKey, generateKeyPairSync, randomBytes, sign as rsaSign, timingSafeEqual, verify as rsaVerify } from "node:crypto";

export type AccessClaims = {
  sub: string;
  email: string;
  name: string;
  accountId: string;
  sessionId: string;
  authenticator: string;
  scope: string;
  clientId: string;
  nonce?: string | null;
  amr?: string[];
  acr?: string;
  auth_time?: number;
  email_verified?: boolean;
  child_account?: boolean;
  mobile?: boolean;
};

type JwtClaims = AccessClaims & {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  typ: "access" | "id";
};

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function sign(unsigned: string, secret: string): string {
  return createHmac("sha256", secret).update(unsigned).digest("base64url");
}

export function signJwt(
  claims: AccessClaims,
  options: { secret: string; issuer: string; ttlSeconds: number; typ: "access" | "id"; now?: Date },
): string {
  const now = Math.floor((options.now ?? new Date()).getTime() / 1000);
  const payload: JwtClaims = {
    ...claims,
    iss: options.issuer,
    aud: claims.clientId,
    iat: now,
    exp: now + options.ttlSeconds,
    typ: options.typ,
  };
  const header = encode({ alg: "HS256", typ: "JWT" });
  const body = encode(payload);
  const unsigned = `${header}.${body}`;
  return `${unsigned}.${sign(unsigned, options.secret)}`;
}

export function verifyJwt(
  token: string,
  secret: string,
  expected: { issuer: string; typ: "access" | "id"; now?: Date; ignoreExpiration?: boolean },
): JwtClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [header, body, signature] = parts;
  if (!header || !body || !signature) {
    return null;
  }
  const expectedSignature = sign(`${header}.${body}`, secret);
  const left = Buffer.from(signature);
  const right = Buffer.from(expectedSignature);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return null;
  }
  return readClaims(body, expected);
}

function readClaims(body: string, expected: { issuer: string; typ: "access" | "id"; now?: Date; ignoreExpiration?: boolean }): JwtClaims | null {
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as JwtClaims;
    const now = Math.floor((expected.now ?? new Date()).getTime() / 1000);
    if (parsed.iss !== expected.issuer || parsed.typ !== expected.typ) {
      return null;
    }
    if (!expected.ignoreExpiration && parsed.exp <= now) {
      return null;
    }
    if (!parsed.sub || !parsed.accountId || !parsed.sessionId || !parsed.authenticator) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type PublicJwk = { kty: string; n: string; e: string; kid: string; alg: "RS256"; use: "sig" };
export type SigningKey = { kid: string; privateKey: string; publicJwk: PublicJwk };

export function generateSigningKey(): SigningKey {
  const kid = randomBytes(12).toString("base64url");
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  return {
    kid,
    privateKey: privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    publicJwk: { kty: "RSA", n: jwk.n ?? "", e: jwk.e ?? "", kid, alg: "RS256", use: "sig" },
  };
}

export function signRs256(claims: Record<string, unknown>, key: SigningKey, options: { issuer: string; audience: string; ttlSeconds: number; now: Date }): string {
  const iat = Math.floor(options.now.getTime() / 1000);
  const header = encode({ alg: "RS256", typ: "JWT", kid: key.kid });
  const body = encode({ ...claims, iss: options.issuer, aud: options.audience, iat, exp: iat + options.ttlSeconds });
  const unsigned = `${header}.${body}`;
  return `${unsigned}.${rsaSign("RSA-SHA256", Buffer.from(unsigned), key.privateKey).toString("base64url")}`;
}

/** Verifies an RS256 ID token issued by this server. Expired tokens are accepted for logout hints. */
export function verifyRs256Hint(token: string, keys: PublicJwk[], issuer: string): { sub: string; aud: string } | null {
  try {
    const [header, body, signature] = token.split(".");
    if (!header || !body || !signature) {
      return null;
    }
    const { kid, alg } = JSON.parse(Buffer.from(header, "base64url").toString("utf8")) as { kid?: string; alg?: string };
    const jwk = keys.find((item) => item.kid === kid);
    if (alg !== "RS256" || !jwk) {
      return null;
    }
    const key = createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: "jwk" });
    if (!rsaVerify("RSA-SHA256", Buffer.from(`${header}.${body}`), key, Buffer.from(signature, "base64url"))) {
      return null;
    }
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { iss?: string; sub?: string; aud?: string };
    return claims.iss === issuer && claims.sub && claims.aud ? { sub: claims.sub, aud: claims.aud } : null;
  } catch {
    return null;
  }
}
