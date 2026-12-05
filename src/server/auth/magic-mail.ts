import { randomBytes } from "node:crypto";
import { getPrisma } from "@/server/db/client";

const MAIL_PREFIX = "magic-mail:";
const MAIL_TTL_MS = 6 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const VERIFY_PATH = "/api/auth/magic-link/verify";
const ALLOWED_QUERY = new Set(["token", "callbackURL", "newUserCallbackURL", "errorCallbackURL"]);

export function magicVerifyLocation(verifyUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(verifyUrl);
  } catch {
    return null;
  }
  if (url.pathname !== VERIFY_PATH || url.username || url.password || url.hash) {
    return null;
  }
  const token = url.searchParams.get("token");
  if (!token || token.length < 16 || token.length > 256) {
    return null;
  }
  for (const key of url.searchParams.keys()) {
    if (!ALLOWED_QUERY.has(key)) {
      return null;
    }
  }
  return `${url.pathname}${url.search}`;
}

export function magicMailOrigin(verifyUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(verifyUrl);
  } catch {
    return null;
  }
  if (url.protocol === "https:") {
    return url.origin;
  }
  if (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) {
    return url.origin;
  }
  return null;
}

export function magicMailLink(origin: string, id: string): string {
  return new URL(`/auth/link/${id}`, origin).toString();
}

export async function publishMagicMailLink(verifyUrl: string): Promise<string> {
  const location = magicVerifyLocation(verifyUrl);
  const origin = magicMailOrigin(verifyUrl);
  if (!location || !origin) {
    throw new Error("The sign-in link could not be prepared.");
  }
  const id = randomBytes(16).toString("base64url");
  const now = new Date();
  await getPrisma().verification.create({
    data: {
      id: randomBytes(16).toString("hex"),
      identifier: `${MAIL_PREFIX}${id}`,
      value: location,
      expiresAt: new Date(now.getTime() + MAIL_TTL_MS),
    },
  });
  return magicMailLink(origin, id);
}

export async function readMagicMailLocation(id: string): Promise<string | null> {
  if (!ID_PATTERN.test(id)) {
    return null;
  }
  const prisma = getPrisma();
  const row = await prisma.verification.findFirst({
    where: { identifier: `${MAIL_PREFIX}${id}` },
  });
  if (!row) {
    return null;
  }
  if (row.expiresAt.getTime() <= Date.now()) {
    await prisma.verification.delete({ where: { id: row.id } }).catch(() => undefined);
    return null;
  }
  return magicVerifyLocation(new URL(row.value, "https://mu-auth.org").toString());
}
