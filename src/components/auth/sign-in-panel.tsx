"use client";

import { useReducer } from "react";
import { AuthCard, AuthCrossLink, AuthNotices, AuthPolicies, AuthScreen, OrDivider } from "@/components/auth/auth-screen";
import { MethodChoices } from "@/components/auth/method-choices";
import {
  AuthenticatorForm,
  CodeForm,
  OtpEmailForm,
  PasskeyStep,
  PasswordForm,
} from "@/components/auth/sign-in/sign-in-forms";
import {
  initialSignInStep,
  signInCopy,
  signInMethods,
  signInReducer,
  type SignInStep,
} from "@/components/auth/sign-in/sign-in-steps";
import { SocialButtons, type SocialChoice } from "@/components/auth/social-buttons";
import { NAVIGATING, useAuthAction } from "@/components/auth/use-auth-action";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { SIGN_IN_METHOD_COPY, type SignInMethod } from "@/lib/auth-factors";
import { authPageHref, continuePath, unwrap } from "@/lib/auth-flow";
import type { Authenticator } from "@/lib/auth-providers";
import { needsTwoFactor, readSecondFactor } from "@/lib/two-factor";

const FAILED = "Sign-in failed. Try again.";

export function SignInPanel({
  configured,
  title,
  description,
  imageUrl,
  returnTo,
  clientId,
  methods,
  social,
  initialError = null,
}: {
  configured: boolean;
  title: string;
  description: string;
  imageUrl: string | null;
  returnTo: string | null;
  clientId: string | null;
  methods: Authenticator[];
  social: SocialChoice[];
  initialError?: string | null;
}) {
  const available = signInMethods(methods);
  const canSwitch = available.length + social.length > 1;
  const [step, dispatch] = useReducer(signInReducer, initialSignInStep(available, canSwitch));
  const { pending, error, message, setMessage, run, navigate, reset } = useAuthAction(FAILED, initialError);

  if (!configured) {
    return <SetupRequired title="Sign-in needs a database" />;
  }

  const go = (authenticator: Authenticator) => navigate(continuePath(authenticator, returnTo));
  const startOver = canSwitch
    ? () => {
        reset();
        dispatch({ type: "start-over" });
      }
    : undefined;

  const signInWithPassword = (email: string, password: string) =>
    run(async () => {
      const data = unwrap(
        await authClient.signIn.email({ email, password, callbackURL: continuePath("email-password", returnTo) }),
        FAILED,
      );
      if (needsTwoFactor(data)) {
        dispatch({ type: "challenge", step: "totp" });
        return;
      }
      const second = readSecondFactor(data);
      if (second === "otp") {
        dispatch({ type: "challenge", step: "second-otp" });
        setMessage("Enter the code from your email. Local log delivery prints it in the server console.");
        return;
      }
      if (second === "passkey") {
        dispatch({ type: "challenge", step: "second-passkey" });
        return;
      }
      return go("email-password");
    });

  const signInWithSocial = (provider: SocialChoice) =>
    run(async () => {
      unwrap(
        await authClient.signIn.social({ provider: provider.provider, callbackURL: continuePath(provider.authenticator, returnTo) }),
        FAILED,
      );
      return NAVIGATING;
    });

  const signInWithPasskey = (authenticator: Authenticator) =>
    run(async () => {
      unwrap(await authClient.signIn.passkey(), FAILED);
      return go(authenticator);
    });

  function renderStep(current: SignInStep) {
    switch (current.name) {
      case "choose":
        return (
          <>
            <SocialButtons social={social} pending={pending} onSelect={signInWithSocial} />
            {social.length > 0 && available.length > 0 ? <OrDivider /> : null}
            <MethodChoices
              choices={available.map((method) => ({
                id: method,
                title: SIGN_IN_METHOD_COPY[method].title,
                detail: SIGN_IN_METHOD_COPY[method].detail,
              }))}
              onSelect={(method) => {
                reset();
                dispatch({ type: "choose", method: method as SignInMethod });
              }}
            />
          </>
        );
      case "method":
        if (current.method === "email-password") {
          return <PasswordForm pending={pending} onBack={startOver} onSubmit={signInWithPassword} />;
        }
        if (current.method === "email-authenticator") {
          return (
            <AuthenticatorForm
              pending={pending}
              onBack={startOver}
              onSubmit={(email, code) =>
                run(async () => {
                  unwrap(await authClient.$fetch("/sign-in/email-authenticator", { method: "POST", body: { email, code } }), FAILED);
                  return go("email-authenticator");
                })
              }
            />
          );
        }
        if (current.method === "otp") {
          return (
            <OtpEmailForm
              pending={pending}
              onBack={startOver}
              onSubmit={(email) =>
                run(async () => {
                  unwrap(await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }), "Could not send the code.");
                  dispatch({ type: "code-sent", email });
                })
              }
            />
          );
        }
        return <PasskeyStep pending={pending} onBack={startOver} onContinue={() => signInWithPasskey("passkey")} />;
      case "otp-code":
        return (
          <CodeForm
            key="otp-code"
            id="otp-code"
            label="Code"
            pending={pending}
            onBack={startOver}
            onSubmit={(otp) =>
              run(async () => {
                unwrap(await authClient.signIn.emailOtp({ email: current.email, otp }), FAILED);
                return go("otp");
              })
            }
          />
        );
      case "totp":
      case "backup": {
        const backup = current.name === "backup";
        return (
          <CodeForm
            key={current.name}
            id="sign-in-app-code"
            label={backup ? "Backup code" : "Authenticator code"}
            inputMode={backup ? "text" : "numeric"}
            pending={pending}
            onSubmit={(code) =>
              run(async () => {
                const verified = backup
                  ? await authClient.twoFactor.verifyBackupCode({ code })
                  : await authClient.twoFactor.verifyTotp({ code });
                unwrap(verified, FAILED);
                return go("email-password");
              })
            }
            after={
              <Button
                type="button"
                variant="link"
                className="h-auto self-center px-1 py-1 text-sm"
                onClick={() => {
                  reset();
                  dispatch({ type: "toggle-backup" });
                }}
              >
                {backup ? "Use an authenticator code" : "Use a backup code"}
              </Button>
            }
          />
        );
      }
      case "second-otp":
        return (
          <CodeForm
            key="second-otp"
            id="second-factor-code"
            label="Email code"
            pending={pending}
            onSubmit={(code) =>
              run(async () => {
                unwrap(await authClient.$fetch("/sign-in/second-factor/otp", { method: "POST", body: { code } }), FAILED);
                return go("email-password");
              })
            }
          />
        );
      case "second-passkey":
        return <PasskeyStep pending={pending} label="Use your passkey" onContinue={() => signInWithPasskey("email-password")} />;
    }
  }

  const copy = signInCopy(step, title, description);

  return (
    <AuthScreen>
      <AuthCard
        imageUrl={imageUrl}
        heading={copy.heading}
        summary={copy.summary}
        footer={
          <>
            <AuthCrossLink prompt="Don't have an account?" href={authPageHref("/sign-up", clientId, returnTo)} label="Sign up" />
            <AuthCrossLink prompt="Child account?" href="/sign-in/child" label="Child sign-in" />
          </>
        }
      >
        <AuthNotices error={error} message={message} />
        {available.length === 0 && social.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">Sign-in is not available right now.</p>
        ) : (
          renderStep(step)
        )}
      </AuthCard>
      <AuthPolicies />
    </AuthScreen>
  );
}
