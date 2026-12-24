import Link from "next/link";
import { AuthCard, AuthPolicies, AuthScreen, authSubmitClass } from "@/components/auth/auth-screen";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <AuthScreen>
      <AuthCard heading="Page not found" summary="The link may be old, or the page may have moved.">
        <Button asChild className={authSubmitClass}>
          <Link href="/">Go to the portal home</Link>
        </Button>
        <Button asChild variant="outline" className={authSubmitClass}>
          <Link href="/documentation">Read the documentation</Link>
        </Button>
      </AuthCard>
      <AuthPolicies />
    </AuthScreen>
  );
}
