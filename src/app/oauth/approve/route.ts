import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { isAuthenticator } from "@/lib/providers";
import { authorizationRedirect, validateAuthorizeRequest } from "@/server/oauth/oauth-rules";
import { getPrisma } from "@/server/db/client";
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
    return NextResponse.json({ error: "temporarily_unavailable" }, { status: 503 });
  }
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error, error_description: validated.description }, { status: 400 });
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    return signInRedirect(request.url, fields);
  }
  let authenticator = session.session.authenticator;
  if (typeof authenticator !== "string" || !isAuthenticator(authenticator)) {
    const row = await getPrisma().session.findFirst({
      where: { id: session.session.id, userId: session.user.id },
      select: { authenticator: true },
    });
    authenticator = row?.authenticator ?? undefined;
  }
  if (typeof authenticator !== "string" || !isAuthenticator(authenticator)) {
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
    return NextResponse.json(
      { error: result.error, error_description: result.description },
      { status: result.status },
    );
  }
  return NextResponse.redirect(result.redirectTo, 303);
}
