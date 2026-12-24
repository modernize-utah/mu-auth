import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { isAuthenticator } from "@/lib/auth-providers";
import { authorizationRedirect, validateAuthorizeRequest } from "@/server/oauth/oauth-rules";
import { readSessionAuthenticator } from "@/server/auth/session-store";
import { oauthError, oauthUnavailable } from "@/server/oauth/http";
import { getOauthService } from "@/server/oauth/runtime";

function signInRedirect(
  requestUrl: string,
  fields: {
    responseType: string;
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    codeChallengeMethod: string;
    state: string;
    scope: string;
    nonce: string;
  },
) {
  const authorize = new URLSearchParams({
    response_type: fields.responseType,
    client_id: fields.clientId,
    redirect_uri: fields.redirectUri,
    code_challenge: fields.codeChallenge,
    code_challenge_method: fields.codeChallengeMethod,
    state: fields.state,
    scope: fields.scope,
  });
  if (fields.nonce) {
    authorize.set("nonce", fields.nonce);
  }
  const signIn = new URL("/sign-in", requestUrl);
  signIn.searchParams.set("client_id", fields.clientId);
  signIn.searchParams.set("return_to", `/oauth/authorize?${authorize.toString()}`);
  return NextResponse.redirect(signIn, 303);
}

export async function POST(request: Request) {
  const form = await request.formData();
  const fields = {
    responseType: String(form.get("response_type") ?? ""),
    clientId: String(form.get("client_id") ?? ""),
    redirectUri: String(form.get("redirect_uri") ?? ""),
    codeChallenge: String(form.get("code_challenge") ?? ""),
    codeChallengeMethod: String(form.get("code_challenge_method") ?? ""),
    state: String(form.get("state") ?? ""),
    scope: String(form.get("scope") ?? ""),
    nonce: String(form.get("nonce") ?? ""),
  };
  const validated = validateAuthorizeRequest(fields);
  const service = getOauthService();
  const current = getAuth();
  if (!service || !current) {
    return oauthUnavailable();
  }
  if (!validated.ok) {
    return oauthError(validated.error, validated.description);
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    return signInRedirect(request.url, fields);
  }
  const stored = session.session.authenticator;
  const authenticator =
    typeof stored === "string" && isAuthenticator(stored)
      ? stored
      : await readSessionAuthenticator(session.session.id, session.user.id);
  if (!authenticator) {
    return signInRedirect(request.url, fields);
  }
  const result = await service.authorize(
    validated.value,
    { id: session.user.id, email: session.user.email, name: session.user.name },
    authenticator,
    {
      ipAddress: request.headers.get("x-forwarded-for"),
      userAgent: request.headers.get("user-agent"),
    },
  );
  if (!result.ok) {
    if (result.error === "access_denied") {
      return NextResponse.redirect(
        authorizationRedirect(validated.value.redirectUri, {
          error: result.error,
          error_description: result.description,
          state: validated.value.state,
        }),
        303,
      );
    }
    return oauthError(result.error, result.description, result.status);
  }
  return NextResponse.redirect(result.redirectTo, 303);
}
