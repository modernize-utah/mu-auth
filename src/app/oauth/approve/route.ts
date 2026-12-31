import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { authPageHref } from "@/lib/auth-flow";
import { authorizePath, readAuthorizeFields } from "@/lib/authorize-params";
import { isAppleRelayEmail } from "@/lib/identity";
import { validateAuthorizeRequest } from "@/server/oauth/oauth-rules";
import { readSessionAuth } from "@/server/auth/session-store";
import { oauthError, oauthUnavailable } from "@/server/oauth/http";
import { reauthSatisfied, withReauthMarker } from "@/server/oauth/reauth";
import { getOauthService } from "@/server/oauth/runtime";

function redirectTo(location: string) {
  return new NextResponse(null, { status: 303, headers: { location } });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const read = (name: string) => String(form.get(name) ?? "");
  const fields = readAuthorizeFields(read);
  const validated = validateAuthorizeRequest(fields);
  const service = getOauthService();
  const current = getAuth();
  if (!service || !current) {
    return oauthUnavailable();
  }
  if (!validated.ok) {
    return oauthError(validated.error, validated.description);
  }
  const authorize = validated.value;
  const secret = process.env.BETTER_AUTH_SECRET ?? "";
  const signIn = () =>
    redirectTo(new URL(authPageHref("/sign-in", fields.clientId, withReauthMarker(authorizePath(fields), authorize.state, secret)), request.url).href);

  if (read("decision") === "cancel") {
    const cancelled = await service.errorRedirect(authorize, "access_denied", "The person cancelled sign-in");
    return cancelled ? redirectTo(cancelled) : oauthError("invalid_request", "redirect_uri is not registered for this account");
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    return signIn();
  }
  const auth = await readSessionAuth(session.session.id, session.user.id);
  if (!auth?.authenticator) {
    return signIn();
  }
  const forced = authorize.prompt === "login" || authorize.maxAge === 0;
  if (forced && !reauthSatisfied(read("reauth"), authorize.state, auth.authTime, secret)) {
    return signIn();
  }
  const result = await service.authorize(
    authorize,
    { id: session.user.id, email: session.user.email, name: session.user.name },
    auth.authenticator,
    {
      ipAddress: request.headers.get("x-forwarded-for"),
      userAgent: request.headers.get("user-agent"),
      amr: auth.amr,
      authTime: auth.authTime,
    },
  );
  if (!result.ok) {
    if (result.error === "login_required") {
      return signIn();
    }
    if (result.error === "access_denied") {
      if (isAppleRelayEmail(session.user.email)) {
        return redirectTo(new URL(`${authorizePath(fields)}&denied=relay`, request.url).href);
      }
      const denied = await service.errorRedirect(authorize, result.error, result.description);
      if (denied) {
        return redirectTo(denied);
      }
    }
    return oauthError(result.error, result.description, result.status);
  }
  return redirectTo(result.redirectTo);
}
