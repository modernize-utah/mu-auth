import { metric } from "@vercel/functions";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { LAST_METHOD_COOKIE, readCookie, SETUP_SKIPPED_COOKIE } from "@/lib/auth-flow";
import { appendExpiredAuthCookies, missingSessionSignInUrl } from "@/lib/embedded-session";
import { safeInternalPath } from "@/lib/return-to";
import { getAuth } from "@/server/auth/auth";
import { postSignInPath } from "@/server/auth/post-sign-in";
import { readIdentity, readSessionAuth } from "@/server/auth/session-store";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const returnTo = safeInternalPath(url.searchParams.get("return_to"));
  const current = getAuth();
  if (!current) {
    metric("auth.continue", 1, { outcome: "unconfigured" });
    return NextResponse.redirect(new URL("/sign-in", url));
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    metric("auth.continue", 1, { outcome: "signed_out" });
    const response = NextResponse.redirect(missingSessionSignInUrl(url.toString(), returnTo));
    appendExpiredAuthCookies(response.headers, process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL);
    return response;
  }
  const [person, auth] = await Promise.all([readIdentity(session.user.id), readSessionAuth(session.session.id, session.user.id)]);
  const skipped = readCookie(request.headers.get("cookie"), SETUP_SKIPPED_COOKIE) === "1";
  const next = postSignInPath(person, auth, returnTo, skipped);
  metric("auth.continue", 1, { outcome: next.startsWith("/auth/") ? "setup" : "complete" });
  const response = NextResponse.redirect(new URL(next, url));
  if (auth?.authenticator) {
    response.headers.append("set-cookie", `${LAST_METHOD_COOKIE}=${auth.authenticator}; Path=/; Max-Age=31536000; SameSite=Lax`);
  }
  return response;
}
