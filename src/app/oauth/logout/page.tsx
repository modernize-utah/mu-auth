import { Suspense } from "react";
import { AuthCard, AuthScreen, AuthScreenFallback, authSubmitClass } from "@/components/auth/auth-screen";
import { Button } from "@/components/ui/button";

type Search = Promise<Record<string, string | string[] | undefined>>;
const FIELDS = ["client_id", "id_token_hint", "post_logout_redirect_uri", "state"];

async function LogoutForm({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  return (
    <AuthScreen>
      <AuthCard heading="Sign out?" summary="This signs you out of Modernize Utah in this browser.">
        <form method="post" action="/oauth/logout/confirm">
          {FIELDS.map((name) => {
            const value = params[name];
            return typeof value === "string" ? <input key={name} type="hidden" name={name} value={value} /> : null;
          })}
          <Button type="submit" className={authSubmitClass}>
            Sign out
          </Button>
        </form>
      </AuthCard>
    </AuthScreen>
  );
}

export default function LogoutPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading" />}>
      <LogoutForm searchParams={searchParams} />
    </Suspense>
  );
}
