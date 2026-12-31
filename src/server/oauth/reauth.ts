import { createHmac } from "node:crypto";
import { safeEqual } from "@/server/oauth/hash";

const MARKER_TTL_MS = 30 * 60 * 1000;

function sign(issuedAt: string, state: string, secret: string) {
  return createHmac("sha256", secret).update(`reauth:${issuedAt}:${state}`).digest("base64url");
}

/** Marks the moment an authorize request asked for a fresh sign-in. */
export function createReauthMarker(state: string, secret: string, now = Date.now()) {
  return `${now}.${sign(String(now), state, secret)}`;
}

/** True when the session was authenticated after this request asked for it. */
export function reauthSatisfied(marker: string | null | undefined, state: string, authTime: Date | null, secret: string, now = Date.now()) {
  const [issuedAt, signature] = (marker ?? "").split(".");
  if (!issuedAt || !signature || !authTime || !/^\d+$/.test(issuedAt)) {
    return false;
  }
  const at = Number(issuedAt);
  return safeEqual(signature, sign(issuedAt, state, secret)) && now - at <= MARKER_TTL_MS && authTime.getTime() >= at;
}

export function withReauthMarker(path: string, state: string, secret: string) {
  return `${path}&reauth=${createReauthMarker(state, secret)}`;
}
