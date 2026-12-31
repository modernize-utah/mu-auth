"use client";

import { useState } from "react";
import { AuthCard, AuthNotices, AuthScreen, authSubmitClass } from "@/components/auth/auth-screen";
import { VerifyEmail } from "@/components/auth/email-challenge";
import { useAuthAction } from "@/components/auth/use-auth-action";
import { Button } from "@/components/ui/button";
import { useAsyncAction } from "@/hooks/use-async-action";
import { authClient } from "@/lib/auth-client";
import { SETUP_SKIPPED_COOKIE, unwrap } from "@/lib/auth-flow";
import { answerEmailLink } from "@/lib/email-challenge-client";

function rememberSkip() {
  document.cookie = `${SETUP_SKIPPED_COOKIE}=1; Path=/; Max-Age=${30 * 24 * 60 * 60}; SameSite=Lax`;
}

export function SetupPanel({
  email,
  verifyEmail,
  addPasskey,
  destination,
}: {
  email: string;
  verifyEmail: boolean;
  addPasskey: boolean;
  destination: string;
}) {
  const [verifying, setVerifying] = useState(verifyEmail);
  const { pending, error, run, navigate } = useAuthAction("Could not add the passkey.");
  const next = () => (verifying && addPasskey ? setVerifying(false) : navigate(destination));

  return (
    <AuthScreen>
      <AuthCard
        heading={verifying ? "Verify your email" : "Add a passkey"}
        summary={verifying ? undefined : "Next time, sign in with Face ID, Touch ID, or your device PIN."}
      >
        <AuthNotices error={error} />
        {verifying ? (
          <VerifyEmail email={email} onVerified={() => void next()} />
        ) : (
          <Button
            type="button"
            className={authSubmitClass}
            disabled={pending}
            onClick={() =>
              void run(async () => {
                unwrap(await authClient.passkey.addPasskey({ authenticatorAttachment: "platform" }), "Could not add the passkey.");
                return navigate(destination);
              })
            }
          >
            {pending ? "Please wait…" : "Add a passkey"}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          className={authSubmitClass}
          disabled={pending}
          onClick={() => {
            rememberSkip();
            next();
          }}
        >
          Not now
        </Button>
      </AuthCard>
    </AuthScreen>
  );
}

export function ApproveEmailPanel({ token, appName, email, choices }: { token: string; appName: string; email: string; choices: number[] }) {
  const [outcome, setOutcome] = useState<boolean | null>(null);
  const { pending, error, run } = useAsyncAction("That sign-in request expired.");
  const answer = (choice: number | null) => void run(async () => setOutcome((await answerEmailLink(token, choice)).approved));

  if (outcome !== null) {
    return (
      <AuthScreen>
        <AuthCard
          heading={outcome ? "Sign-in approved" : "Sign-in stopped"}
          summary={outcome ? `Return to the screen where you started signing in to ${appName}. You can close this page.` : "Nobody was signed in. You can close this page."}
        >
          {null}
        </AuthCard>
      </AuthScreen>
    );
  }
  return (
    <AuthScreen>
      <AuthCard heading={`Sign in to ${appName}?`} summary={`Someone asked to sign in as ${email}. Choose the number shown on your sign-in screen.`}>
        <AuthNotices error={error} />
        <div className="grid grid-cols-3 gap-3">
          {choices.map((choice) => (
            <Button key={choice} type="button" variant="outline" className="h-14 text-xl" disabled={pending} onClick={() => answer(choice)}>
              {choice}
            </Button>
          ))}
        </div>
        <p className="text-center text-sm text-muted-foreground">If you did not start this, or someone sent you a number, stop the sign-in.</p>
        <Button type="button" variant="ghost" className={authSubmitClass} disabled={pending} onClick={() => answer(null)}>
          This wasn&apos;t me
        </Button>
      </AuthCard>
    </AuthScreen>
  );
}
