import { createHmac, timingSafeEqual } from "node:crypto";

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
