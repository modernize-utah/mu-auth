import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthScreenFallback } from "@/components/auth/auth-screen";
import { SetupPanel } from "@/components/auth/setup-panels";
import { authPageHref, clientIdFromPath } from "@/lib/auth-flow";
import { safeInternalPath } from "@/lib/return-to";
import { getAuth } from "@/server/auth/auth";
import { setupOffers } from "@/server/auth/post-sign-in";
import { readIdentity, readSessionAuth } from "@/server/auth/session-store";

type Props = { searchParams: Promise<{ return_to?: string | string[] }> };

async function SetupGate({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const returnTo = safeInternalPath(typeof params.return_to === "string" ? params.return_to : null);
  const session = await getAuth()?.api.getSession({ headers: await headers() });
  if (!session) {
    redirect(authPageHref("/sign-in", clientIdFromPath(returnTo), returnTo));
  }
  const [person, auth] = await Promise.all([readIdentity(session.user.id), readSessionAuth(session.session.id, session.user.id)]);
  const offers = person ? setupOffers(person, auth) : null;
  if (!person || !offers || (!offers.verifyEmail && !offers.addPasskey)) {
    redirect(returnTo ?? "/app");
  }
  return <SetupPanel email={person.email} {...offers} destination={returnTo ?? "/app"} />;
}

export default function SetupPage(props: Props) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading" />}>
      <SetupGate {...props} />
    </Suspense>
  );
}
