"use client";

import { useState } from "react";
import { EmailField, NameField, NewPasswordField } from "@/components/auth/auth-fields";
import { AuthenticatorEnrollment } from "@/components/auth/authenticator-enrollment";
import { AuthCard, AuthCrossLink, AuthNotices, AuthPolicies, AuthScreen, OrDivider, authSubmitClass } from "@/components/auth/auth-screen";
import { CancelSignIn } from "@/components/auth/authorize-form";
import { EmailCodeStep, OwnershipStep } from "@/components/auth/email-challenge";
import { ChooseAnotherWay, MethodChoices } from "@/components/auth/method-choices";
import { PasskeyStep } from "@/components/auth/sign-in/sign-in-forms";
import { SocialButtons, type SocialChoice } from "@/components/auth/social-buttons";
import { NAVIGATING, useAuthAction } from "@/components/auth/use-auth-action";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { saveFactors } from "@/hooks/use-profile";
import { authClient } from "@/lib/auth-client";
import { SIGN_UP_METHOD_COPY, type SignUpMethod } from "@/lib/auth-factors";
import { authPageHref, continuePath, unwrap } from "@/lib/auth-flow";
import type { Authenticator } from "@/lib/auth-providers";
import { APP_NAME } from "@/lib/brand";
import { startChallenge, verifyChallenge, type ChallengeResult, type OwnershipProof, type StartedChallenge } from "@/lib/email-challenge-client";
import { passkeySignUpContext } from "@/lib/passkey-signup";
import { readAuthenticatorEnrollment } from "@/lib/two-factor";

type Enrollment = { totpURI: string; backupCodes: string[] };

const SIGN_UP_METHODS = Object.keys(SIGN_UP_METHOD_COPY) as SignUpMethod[];
const CREATE_FAILED = "Could not create the account.";
const usesPassword = (method: SignUpMethod | null) => method === "password" || method === "password-mfa" || method === "authenticator";

export function SignUpPanel({
  configured,
  title,
  returnTo,
  clientId,
  social,
  initialError = null,
  loginHint = "",
}: {
  configured: boolean;
  title: string;
  returnTo: string | null;
  clientId: string | null;
  social: SocialChoice[];
  initialError?: string | null;
  loginHint?: string;
}) {
  const [method, setMethod] = useState<SignUpMethod | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(loginHint);
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState<(StartedChallenge & { round: number }) | null>(null);
  const [verified, setVerified] = useState(false);
  const [proof, setProof] = useState<OwnershipProof | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const { pending, error, message, setError, run, navigate, reset } = useAuthAction(CREATE_FAILED, initialError);

  if (!configured) {
    return <SetupRequired title="Sign-up needs a database" />;
  }

  const go = (authenticator: Authenticator) => navigate(continuePath(authenticator, returnTo));
  const purpose = method === "code" ? "sign-in" : "sign-up";

  function choose(next: SignUpMethod | null) {
    reset();
    setMethod(next);
    setSent(null);
    setVerified(false);
    setProof(null);
    setEnrollment(null);
  }

  async function createWithPassword() {
    unwrap(await authClient.signUp.email({ name, email, password, callbackURL: continuePath("email-password", returnTo) }), CREATE_FAILED);
    if (method === "password") {
      return go("email-password");
    }
    const next = readAuthenticatorEnrollment(
      unwrap(await authClient.twoFactor.enable({ password, issuer: APP_NAME }), "Could not start the authenticator app."),
    );
    if (!next) {
      throw new Error("Could not start the authenticator app.");
    }
    setEnrollment(next);
  }

  const createWithPasskey = () =>
    run(async () => {
      unwrap(
        await authClient.passkey.addPasskey({
          authenticatorAttachment: method === "device" ? "platform" : "cross-platform",
          context: passkeySignUpContext(name, email),
          createSession: true,
        }),
        "Could not create the passkey.",
      );
      return go("passkey");
    });

  const sendCode = () =>
    run(async () => {
      const started = await startChallenge({ email, purpose, name, clientId });
      setSent({ ...started, round: (sent?.round ?? 0) + 1 });
    });

  function settle(result: ChallengeResult) {
    if (result.status === "proof-required") {
      setProof(result);
      return;
    }
    return go("otp");
  }

  const confirm = (code: string) =>
    run(async () => {
      const result = await verifyChallenge(purpose, code);
      if (purpose === "sign-in") {
        return settle(result);
      }
      if (usesPassword(method)) {
        try {
          return await createWithPassword();
        } catch (caught) {
          setSent(null);
          throw caught;
        }
      }
      setVerified(true);
    });

  const heading = enrollment
    ? "Set up your authenticator app"
    : proof
      ? "Confirm this account"
      : sent && !verified
        ? "Enter your code"
        : method
          ? SIGN_UP_METHOD_COPY[method].title
          : "Create your account";
  const summary = enrollment
    ? "Your account is created. Finish this step to sign in."
    : proof
      ? "One more check keeps this account safe."
      : verified
        ? "Your email is verified. Create your passkey to finish."
        : sent
          ? `We sent a code to ${email}.`
          : method
            ? SIGN_UP_METHOD_COPY[method].step
            : `Choose one way to create your account for ${title}.`;

  function renderBody() {
    if (enrollment) {
      return (
        <AuthenticatorEnrollment
          totpURI={enrollment.totpURI}
          backupCodes={enrollment.backupCodes}
          pending={pending}
          error={null}
          submitLabel="Continue"
          onVerify={(code) =>
            run(async () => {
              unwrap(await authClient.twoFactor.verifyTotp({ code }), "That code was not accepted.");
              await saveFactors(
                method === "password-mfa"
                  ? { singleFactors: ["email-password"], secondFactor: "authenticator" }
                  : { singleFactors: ["email-password", "provider", "otp", "email-authenticator"], secondFactor: null },
              );
              return go("email-password");
            })
          }
        />
      );
    }
    if (!method) {
      return (
        <>
          <SocialButtons
            social={social}
            pending={pending}
            onSelect={(provider) =>
              run(async () => {
                unwrap(
                  await authClient.signIn.social({
                    provider: provider.provider,
                    callbackURL: continuePath(provider.authenticator, returnTo),
                    errorCallbackURL: authPageHref("/sign-up", clientId, returnTo),
                  }),
                  CREATE_FAILED,
                );
                return NAVIGATING;
              })
            }
          />
          {social.length > 0 ? <OrDivider /> : null}
          <MethodChoices
            choices={SIGN_UP_METHODS.map((id) => ({ id, title: SIGN_UP_METHOD_COPY[id].title, detail: SIGN_UP_METHOD_COPY[id].detail }))}
            onSelect={(id) => choose(id as SignUpMethod)}
          />
        </>
      );
    }
    if (proof) {
      return <OwnershipStep purpose="sign-in" proof={proof} pending={pending} run={run} onDone={settle} onBack={() => choose(null)} />;
    }
    if (verified) {
      return <PasskeyStep pending={pending} label="Create passkey" onBack={() => choose(null)} onContinue={() => void createWithPasskey()} />;
    }
    if (sent) {
      return (
        <EmailCodeStep
          key={sent.round}
          id="sign-up-code"
          pending={pending}
          cooldown={sent.cooldown}
          match={sent.match}
          onBack={() => choose(null)}
          onResend={() => void sendCode()}
          onSubmit={(code) => void confirm(code)}
          onApproved={(result) => void settle(result)}
          onError={setError}
        />
      );
    }
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void sendCode();
        }}
      >
        <NameField id="sign-up-name" value={name} onChange={setName} />
        <EmailField id="sign-up-email" value={email} onChange={setEmail} />
        {usesPassword(method) ? <NewPasswordField id="sign-up-password" value={password} onChange={setPassword} /> : null}
        {method === "password-mfa" ? (
          <p className="text-sm text-muted-foreground">
            Email codes and providers are turned off for this account so they cannot skip the second step.
          </p>
        ) : null}
        <Button type="submit" disabled={pending} className={authSubmitClass}>
          {pending ? "Please wait…" : method === "code" ? "Email me a code" : usesPassword(method) ? "Create account" : "Continue"}
        </Button>
        <ChooseAnotherWay onClick={() => choose(null)} />
      </form>
    );
  }

  return (
    <AuthScreen>
      <AuthCard
        heading={heading}
        summary={summary}
        footer={<AuthCrossLink prompt="Already have an account?" href={authPageHref("/sign-in", clientId, returnTo)} label="Sign in" />}
      >
        <AuthNotices error={error} message={message} />
        {renderBody()}
        {enrollment ? null : <CancelSignIn returnTo={returnTo} />}
      </AuthCard>
      <AuthPolicies />
    </AuthScreen>
  );
}
