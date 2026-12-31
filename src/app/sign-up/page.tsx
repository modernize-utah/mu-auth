import { Suspense } from "react";
import { AuthScreenFallback } from "@/components/auth/auth-screen";
import { SignUpPanel } from "@/components/auth/sign-up-panel";
import { signInErrorMessage } from "@/lib/embedded-session";
import { loadSignInContext } from "@/server/auth/sign-in-context";

async function SignUpGate({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const clientId = Array.isArray(params.client_id) ? params.client_id[0] : params.client_id;
  const returnTo = Array.isArray(params.return_to) ? params.return_to[0] : params.return_to;
  const context = await loadSignInContext({ client_id: clientId, return_to: returnTo });
  return (
    <SignUpPanel
      configured={context.configured}
      title={context.title}
      returnTo={context.returnTo}
      clientId={context.clientId}
      social={context.social}
      loginHint={context.loginHint}
      initialError={signInErrorMessage(Array.isArray(params.error) ? params.error[0] : params.error)}
    />
  );
}

export default function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading sign-up" />}>
      <SignUpGate searchParams={searchParams} />
    </Suspense>
  );
}
