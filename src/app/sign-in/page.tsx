import { Suspense } from "react";
import { AuthScreenFallback } from "@/components/auth/auth-screen";
import { SignInPanel } from "@/components/auth/sign-in-panel";
import { signInErrorMessage } from "@/lib/embedded-session";
import { loadSignInContext } from "@/server/auth/sign-in-context";

async function SignInGate({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const clientId = Array.isArray(params.client_id) ? params.client_id[0] : params.client_id;
  const returnTo = Array.isArray(params.return_to) ? params.return_to[0] : params.return_to;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const context = await loadSignInContext({ client_id: clientId, return_to: returnTo });
  return <SignInPanel {...context} initialError={signInErrorMessage(error)} />;
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading sign-in" />}>
      <SignInGate searchParams={searchParams} />
    </Suspense>
  );
}
