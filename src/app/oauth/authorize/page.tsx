import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { accountImageSrc } from "@/lib/account-image";
import { authPageHref } from "@/lib/auth-flow";
import { authorizePath, readAuthorizeFields, sharedClaims } from "@/lib/authorize-params";
import { SOCIAL_PROVIDERS } from "@/lib/auth-providers";
import { getAuth } from "@/server/auth/auth";
import { readSessionAuth } from "@/server/auth/session-store";
import { reauthenticationNeeded } from "@/server/oauth/oauth-service";
import { reauthSatisfied, withReauthMarker } from "@/server/oauth/reauth";
import { AuthorizeForm } from "@/components/auth/authorize-form";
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
  const fields = readAuthorizeFields((name) => first(params[name]));
  const reauth = first(params.reauth) ?? null;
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

  const returnTo = authorizePath(fields);
  const secret = process.env.BETTER_AUTH_SECRET ?? "";
  const request = validated.value;
  const freshReturn = withReauthMarker(returnTo, request.state, secret);
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    redirect(authPageHref(request.prompt === "create" ? "/sign-up" : "/sign-in", fields.clientId, freshReturn));
  }
  const auth = await readSessionAuth(session.session.id, session.user.id);
  const justSignedIn = reauthSatisfied(reauth, request.state, auth?.authTime ?? null, secret);
  const needed = reauthenticationNeeded(request, auth ?? {}, new Date(), "start");
  const socialBlocked = account.hideSocialLogin && SOCIAL_PROVIDERS.some((item) => item.authenticator === auth?.authenticator);
  if (socialBlocked || (needed && !justSignedIn)) {
    redirect(authPageHref("/sign-in", fields.clientId, freshReturn));
  }

  const imageSrc = accountImageSrc(account.imageUrl, account.id);
  const signInHref = authPageHref("/sign-in", fields.clientId, freshReturn);
  const cancel = (
    <AuthorizeForm fields={fields} action="cancel">
      <Button type="submit" variant="outline" className={authSubmitClass}>
        Cancel
      </Button>
    </AuthorizeForm>
  );

  if (needed === "mfa") {
    return (
      <AuthScreen>
        <AuthCard
          imageUrl={imageSrc}
          heading="A stronger sign-in is needed"
          summary={`${account.title} requires a passkey, or a password with a second step.`}
        >
          <Button asChild className={authSubmitClass}>
            <Link href={`/account/security?return_to=${encodeURIComponent(freshReturn)}`}>Set up a passkey or second step</Link>
          </Button>
          <Button asChild variant="outline" className={authSubmitClass}>
            <Link href={signInHref}>Sign in another way</Link>
          </Button>
          {cancel}
        </AuthCard>
      </AuthScreen>
    );
  }

  if (first(params.denied) === "relay") {
    const linkPath = `/account/providers?link=apple&return_to=${encodeURIComponent(freshReturn)}`;
    return (
      <AuthScreen>
        <AuthCard
          imageUrl={imageSrc}
          heading="Use your approved email"
          summary={`${account.title} only admits approved email addresses, and Apple hid yours. Sign in with your approved email, then connect Apple to that account.`}
        >
          <form method="post" action="/account/release-apple">
            <input type="hidden" name="next" value={authPageHref("/sign-in", fields.clientId, linkPath)} />
            <Button type="submit" className={authSubmitClass}>
              Sign in with my approved email
            </Button>
          </form>
          {cancel}
        </AuthCard>
      </AuthScreen>
    );
  }

  const shared = sharedClaims(request.scope, account.mobile);

  return (
    <AuthScreen>
      <AuthCard
        imageUrl={imageSrc}
        heading={`Continue to ${account.title}`}
        summary={account.description || "Review what this application will receive."}
        footer={<AuthorizeSessionActions email={session.user.email} signInHref={signInHref} />}
      >
        <div className="rounded-xl border border-border px-4 py-3 text-sm">
          <p className="font-medium">{account.title} will receive:</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {shared.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <AuthorizeForm fields={fields} reauth={reauth} className="flex flex-col gap-4">
          <Button type="submit" className={authSubmitClass}>
            Continue
          </Button>
        </AuthorizeForm>
        {cancel}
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
