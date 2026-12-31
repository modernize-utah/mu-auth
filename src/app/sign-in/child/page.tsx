import { Suspense } from "react";
import { AuthScreenFallback } from "@/components/auth/auth-screen";
import { ChildSignInPanel } from "@/components/auth/child-sign-in-panel";
import { loadSignInContext } from "@/server/auth/sign-in-context";

async function ChildSignInGate({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const clientId = Array.isArray(params.client_id) ? params.client_id[0] : params.client_id;
  const returnTo = Array.isArray(params.return_to) ? params.return_to[0] : params.return_to;
  const context = await loadSignInContext({ client_id: clientId, return_to: returnTo });
  return <ChildSignInPanel configured={context.configured} returnTo={context.returnTo} clientId={context.clientId} />;
}

export default function ChildSignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading child sign-in" />}>
      <ChildSignInGate searchParams={searchParams} />
    </Suspense>
  );
}
