import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { accountImageSrc } from "@/lib/account-image";
import { authPageHref } from "@/lib/auth-flow";
import { getAuth } from "@/server/auth/auth";
import { validateAuthorizeRequest } from "@/server/oauth/oauth-rules";
import { findPublicClient } from "@/server/oauth/oauth-repository";
import { AuthorizeSessionActions } from "@/components/auth/authorize-session-actions";
import { AuthCard, AuthPolicies, AuthScreen, AuthScreenFallback, authSubmitClass } from "@/components/auth/auth-screen";
import { Button } from "@/components/ui/button";

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function AuthorizeGate({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const fields = {
    responseType: first(params.response_type) ?? "",
    clientId: first(params.client_id) ?? "",
    redirectUri: first(params.redirect_uri) ?? "",
    codeChallenge: first(params.code_challenge) ?? "",
    codeChallengeMethod: first(params.code_challenge_method) ?? "",
    state: first(params.state) ?? "",
    scope: first(params.scope) ?? "",
    nonce: first(params.nonce) ?? "",
  };
  const validated = validateAuthorizeRequest(fields);
  if (!validated.ok) {
    return (
      <AuthScreen>
        <AuthCard heading="This sign-in link is incomplete" summary={validated.description}>
          <Button variant="outline" asChild className={authSubmitClass}>
            <Link href="/">Go to the portal home</Link>
          </Button>
        </AuthCard>
      </AuthScreen>
    );
  }

  const current = getAuth();
  if (!current) {
    return (
      <AuthScreen>
        <AuthCard heading="Sign-in needs a database" summary={"Set DATABASE_URL and BETTER_AUTH_SECRET before applications can sign people in."}>
          <Button variant="outline" asChild className={authSubmitClass}>
            <Link href="/">Go to the portal home</Link>
          </Button>
        </AuthCard>
      </AuthScreen>
    );
  }

  const account = await findPublicClient(validated.value.clientId).catch(() => null);
  if (!account) {
    return (
      <AuthScreen>
        <AuthCard heading="Unknown application" summary={"This client id is not registered with the portal."}>
          <Button variant="outline" asChild className={authSubmitClass}>
            <Link href="/">Go to the portal home</Link>
          </Button>
        </AuthCard>
      </AuthScreen>
    );
  }

  const returnTo = `/oauth/authorize?${new URLSearchParams({
    response_type: fields.responseType,
    client_id: fields.clientId,
    redirect_uri: fields.redirectUri,
    code_challenge: fields.codeChallenge,
    code_challenge_method: fields.codeChallengeMethod,
    state: fields.state,
    scope: fields.scope,
    ...(fields.nonce ? { nonce: fields.nonce } : {}),
  }).toString()}`;
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    redirect(authPageHref("/sign-in", fields.clientId, returnTo));
  }

  const imageSrc = accountImageSrc(account.imageUrl, account.id);

  return (
    <AuthScreen>
      <AuthCard
        imageUrl={imageSrc}
        heading={`Continue to ${account.title}`}
        summary={account.description || "This application will receive your name, email, and the sign-in method you used."}
        footer={
          <AuthorizeSessionActions
            email={session.user.email}
            signInHref={authPageHref("/sign-in", fields.clientId, returnTo)}
          />
        }
      >
        <form method="post" action="/oauth/approve" className="flex flex-col gap-4">
          <input type="hidden" name="response_type" value={fields.responseType} />
          <input type="hidden" name="client_id" value={fields.clientId} />
          <input type="hidden" name="redirect_uri" value={fields.redirectUri} />
          <input type="hidden" name="code_challenge" value={fields.codeChallenge} />
          <input type="hidden" name="code_challenge_method" value={fields.codeChallengeMethod} />
          <input type="hidden" name="state" value={fields.state} />
          <input type="hidden" name="scope" value={fields.scope} />
          {fields.nonce ? <input type="hidden" name="nonce" value={fields.nonce} /> : null}
          <Button type="submit" className={authSubmitClass}>
            Continue
          </Button>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          {account.title} gets its own session. Your other applications stay signed in as they are.
        </p>
      </AuthCard>
      <AuthPolicies />
    </AuthScreen>
  );
}

export default function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading" />}>
      <AuthorizeGate searchParams={searchParams} />
    </Suspense>
  );
}
