import { metric } from "@vercel/functions";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { identityNeedsDetails } from "@/lib/identity";
import { isAuthenticator } from "@/lib/auth-providers";
import { appendExpiredAuthCookies, missingSessionSignInUrl } from "@/lib/embedded-session";
import { safeInternalPath } from "@/lib/return-to";
import { readIdentity, saveSessionAuthenticator } from "@/server/auth/session-store";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const authenticator = url.searchParams.get("authenticator");
  const destination = safeInternalPath(url.searchParams.get("return_to")) ?? "/app";
  const current = getAuth();
  if (!current) {
    metric("auth.continue", 1, { outcome: "unconfigured" });
    return NextResponse.redirect(new URL("/sign-in", url));
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    metric("auth.continue", 1, { outcome: "signed_out" });
    const response = NextResponse.redirect(
      missingSessionSignInUrl(url.toString(), safeInternalPath(url.searchParams.get("return_to"))),
    );
    appendExpiredAuthCookies(response.headers, process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL);
    return response;
  }
  if (authenticator && isAuthenticator(authenticator)) {
    await saveSessionAuthenticator(session.session.id, session.user.id, authenticator);
  }
  const person = await readIdentity(session.user.id);
  if (person && identityNeedsDetails(person)) {
    const finish = new URL("/auth/finish", url);
    if (authenticator && isAuthenticator(authenticator)) {
      finish.searchParams.set("authenticator", authenticator);
    }
    const returnTo = safeInternalPath(url.searchParams.get("return_to"));
    if (returnTo) {
      finish.searchParams.set("return_to", returnTo);
    }
    metric("auth.continue", 1, { outcome: "needs_details" });
    return NextResponse.redirect(finish);
  }
  metric("auth.continue", 1, { outcome: "complete" });
  return NextResponse.redirect(new URL(destination, url));
}
