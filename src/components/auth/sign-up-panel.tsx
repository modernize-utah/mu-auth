"use client";

import { useState } from "react";
import { EmailField, NameField, PasswordField } from "@/components/auth/auth-fields";
import { AuthenticatorEnrollment } from "@/components/auth/authenticator-enrollment";
import { AuthCard, AuthCrossLink, AuthNotices, AuthPolicies, AuthScreen, OrDivider, authSubmitClass } from "@/components/auth/auth-screen";
import { ChooseAnotherWay, MethodChoices } from "@/components/auth/method-choices";
import { CodeForm } from "@/components/auth/sign-in/sign-in-forms";
import { SocialButtons, type SocialChoice } from "@/components/auth/social-buttons";
import { NAVIGATING, useAuthAction } from "@/components/auth/use-auth-action";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { saveFactors } from "@/hooks/use-profile";
import { authClient } from "@/lib/auth-client";
import { SIGN_UP_METHOD_COPY, type SignUpMethod } from "@/lib/auth-factors";
import { authPageHref, continuePath, unwrap } from "@/lib/auth-flow";
import { APP_NAME } from "@/lib/brand";
import { passkeySignUpContext } from "@/lib/passkey-signup";
import { readAuthenticatorEnrollment } from "@/lib/two-factor";

type Enrollment = { totpURI: string; backupCodes: string[] };

const SIGN_UP_METHODS = Object.keys(SIGN_UP_METHOD_COPY) as SignUpMethod[];
const CREATE_FAILED = "Could not create the account.";

function submitLabel(method: SignUpMethod) {
  if (method === "code") {
    return "Email me a code";
  }
  return method === "password" || method === "authenticator" ? "Create account" : "Continue";
}

export function SignUpPanel({
  configured,
  title,
  returnTo,
  clientId,
  social,
}: {
  configured: boolean;
  title: string;
  returnTo: string | null;
  clientId: string | null;
  social: SocialChoice[];
}) {
  const [method, setMethod] = useState<SignUpMethod | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const { pending, error, message, setMessage, run, navigate, reset } = useAuthAction(CREATE_FAILED);

  if (!configured) {
    return <SetupRequired title="Sign-up needs a database" />;
  }

  function choose(next: SignUpMethod | null) {
    reset();
    setMethod(next);
    setCodeSent(false);
    setEnrollment(null);
  }

  const createWithPassword = (withAuthenticator: boolean) =>
    run(async () => {
      unwrap(
        await authClient.signUp.email({ name, email, password, callbackURL: continuePath("email-password", returnTo) }),
        CREATE_FAILED,
      );
      if (!withAuthenticator) {
        return navigate(continuePath("email-password", returnTo));
      }
      const next = readAuthenticatorEnrollment(
        unwrap(await authClient.twoFactor.enable({ password, issuer: APP_NAME }), "Could not start the authenticator app."),
      );
      if (!next) {
        throw new Error("Could not start the authenticator app.");
      }
      setEnrollment(next);
    });

  const createWithPasskey = (attachment: "platform" | "cross-platform") =>
    run(async () => {
      unwrap(
        await authClient.passkey.addPasskey({
          name: attachment === "platform" ? "This device" : "Security key",
          authenticatorAttachment: attachment,
          context: passkeySignUpContext(name, email),
          createSession: true,
        }),
        "Could not create the passkey.",
      );
      return navigate(continuePath("passkey", returnTo));
    });

  const sendCode = () =>
    run(async () => {
      unwrap(await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }), "Could not send the code.");
      setCodeSent(true);
      setMessage("Enter the code from your email. Local log delivery prints it in the server console.");
    });

  function submitDetails() {
    if (method === "password" || method === "authenticator") {
      void createWithPassword(method === "authenticator");
    } else if (method === "device" || method === "key") {
      void createWithPasskey(method === "device" ? "platform" : "cross-platform");
    } else {
      void sendCode();
    }
  }

  const heading = enrollment
    ? "Set up your authenticator app"
    : codeSent
      ? "Enter your code"
      : method
        ? SIGN_UP_METHOD_COPY[method].title
        : "Create your account";
  const summary = enrollment
    ? "Your account is created. Finish this step to sign in."
    : codeSent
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
              await saveFactors({ singleFactors: ["email-password", "provider", "otp", "email-authenticator"], secondFactor: null });
              return navigate(continuePath("email-password", returnTo));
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
    if (codeSent) {
      return (
        <CodeForm
          id="sign-up-code"
          label="Code"
          pending={pending}
          onBack={() => choose(null)}
          onSubmit={(otp) =>
            run(async () => {
              unwrap(await authClient.signIn.emailOtp({ email, otp, name }), CREATE_FAILED);
              return navigate(continuePath("otp", returnTo));
            })
          }
        />
      );
    }
    const needsPassword = method === "password" || method === "authenticator";
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submitDetails();
        }}
      >
        <NameField id="sign-up-name" value={name} onChange={setName} />
        <EmailField id="sign-up-email" value={email} onChange={setEmail} />
        {needsPassword ? (
          <PasswordField
            id="sign-up-password"
            autoComplete="new-password"
            minLength={12}
            hint="12 to 128 characters."
            value={password}
            onChange={setPassword}
          />
        ) : null}
        <Button type="submit" disabled={pending} className={authSubmitClass}>
          {pending ? "Please wait…" : submitLabel(method)}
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
      </AuthCard>
      <AuthPolicies />
    </AuthScreen>
  );
}
