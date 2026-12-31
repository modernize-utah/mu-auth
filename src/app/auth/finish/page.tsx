import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FinishIdentityPanel } from "@/components/auth/finish-identity-panel";
import { getAuth } from "@/server/auth/auth";
import { needsName } from "@/server/auth/post-sign-in";
import { AUTHENTICATOR_LABELS, isAuthenticator } from "@/lib/auth-providers";
import { safeInternalPath } from "@/lib/return-to";
import { readIdentity, readSessionAuth } from "@/server/auth/session-store";

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function FinishIdentityGate({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const returnTo = safeInternalPath(first(params.return_to));
  const destination = returnTo ?? "/app";
  const current = getAuth();
  if (!current) {
    redirect("/sign-in");
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    redirect(returnTo ? `/sign-in?return_to=${encodeURIComponent(returnTo)}` : "/sign-in");
  }
  const person = await readIdentity(session.user.id);
  const auth = await readSessionAuth(session.session.id, session.user.id);
  const authenticator = auth?.authenticator;
  if (!person || !needsName(person, auth)) {
    redirect(destination);
  }
  const providerLabel = authenticator && isAuthenticator(authenticator) ? AUTHENTICATOR_LABELS[authenticator] : null;

  return (
    <FinishIdentityPanel
      name={person.name.trim().slice(0, 80)}
      email={person.email}
      providerLabel={providerLabel}
      destination={destination}
    />
  );
}

export default function FinishIdentityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<main id="main" className="p-6">Loading</main>}>
      <FinishIdentityGate searchParams={searchParams} />
    </Suspense>
  );
}
