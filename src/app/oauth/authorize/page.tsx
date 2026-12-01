import { Suspense } from "react";
import { accountImageSrc } from "@/lib/account-image";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth } from "@/lib/auth";
import { validateAuthorizeRequest } from "@/server/oauth/oauth-rules";
import { findPublicClient } from "@/server/oauth/oauth-repository";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
      <main id="main" className="mx-auto flex w-full max-w-lg flex-1 items-center p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>This sign-in link is incomplete</CardTitle>
            <CardDescription>{validated.description}</CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  const current = getAuth();
  if (!current) {
    return (
      <main id="main" className="mx-auto flex w-full max-w-lg flex-1 items-center p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Sign-in needs a database</CardTitle>
            <CardDescription>Set DATABASE_URL and BETTER_AUTH_SECRET before applications can sign people in.</CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  const account = await findPublicClient(validated.value.clientId).catch(() => null);
  if (!account) {
    return (
      <main id="main" className="mx-auto flex w-full max-w-lg flex-1 items-center p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Unknown application</CardTitle>
            <CardDescription>This client id is not registered with the portal.</CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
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
    redirect(`/sign-in?client_id=${encodeURIComponent(fields.clientId)}&return_to=${encodeURIComponent(returnTo)}`);
  }

  const imageSrc = accountImageSrc(account.imageUrl, account.id);

  return (
    <main id="main" className="mx-auto flex w-full max-w-lg flex-1 items-center p-6">
      <Card className="w-full">
        <CardHeader>
          {imageSrc ? <img src={imageSrc} alt="" className="mb-3 h-12 w-12 rounded-md object-cover" /> : null}
          <CardTitle>Continue to {account.title}</CardTitle>
          <CardDescription>
            {account.description || "This application will receive your name, email, and the sign-in method you used."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="post" action="/oauth/approve" className="flex flex-col gap-3">
            <input type="hidden" name="response_type" value={fields.responseType} />
            <input type="hidden" name="client_id" value={fields.clientId} />
            <input type="hidden" name="redirect_uri" value={fields.redirectUri} />
            <input type="hidden" name="code_challenge" value={fields.codeChallenge} />
            <input type="hidden" name="code_challenge_method" value={fields.codeChallengeMethod} />
            <input type="hidden" name="state" value={fields.state} />
            <input type="hidden" name="scope" value={fields.scope} />
            {fields.nonce ? <input type="hidden" name="nonce" value={fields.nonce} /> : null}
            <Button type="submit">Continue</Button>
          </form>
          <p className="mt-4 text-sm text-muted-foreground">
            Signed in as {session.user.email}. Sessions for {account.title} stay separate from your other accounts.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}

export default function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<main id="main" className="p-6">Loading</main>}>
      <AuthorizeGate searchParams={searchParams} />
    </Suspense>
  );
}
