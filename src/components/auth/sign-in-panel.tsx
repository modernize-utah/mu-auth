"use client";

import { useEffect, useReducer, useState } from "react";
import { NewPasswordField } from "@/components/auth/auth-fields";
import { AuthCard, AuthCrossLink, AuthNotices, AuthPolicies, AuthScreen, OrDivider } from "@/components/auth/auth-screen";
import { CancelSignIn } from "@/components/auth/authorize-form";
import { EmailCodeStep, LinkButton, OwnershipStep } from "@/components/auth/email-challenge";
import { MethodChoices } from "@/components/auth/method-choices";
import {
  AuthenticatorForm,
  CodeForm,
  OtpEmailForm,
  PasskeyStep,
  PasswordForm,
  StepForm,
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
import { authClient } from "@/lib/auth-client";
import { SIGN_IN_METHOD_COPY, type SignInMethod } from "@/lib/auth-factors";
import { authPageHref, continuePath, unwrap } from "@/lib/auth-flow";
import type { Authenticator } from "@/lib/auth-providers";
import { resetPassword, startChallenge, verifyChallenge, type ChallengeResult } from "@/lib/email-challenge-client";
import { needsTwoFactor, readSecondFactor } from "@/lib/two-factor";

const FAILED = "Sign-in failed. Try again.";

function NewPasswordForm({ pending, onSubmit }: { pending: boolean; onSubmit: (password: string) => void }) {
  const [password, setPassword] = useState("");
  return (
    <StepForm pending={pending} submitLabel="Save password" onSubmit={() => onSubmit(password)}>
      <NewPasswordField id="reset-password" label="New password" value={password} onChange={setPassword} />
    </StepForm>
  );
}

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
  loginHint = "",
  lastMethod = null,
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
  loginHint?: string;
  lastMethod?: Authenticator | null;
}) {
  const available = signInMethods(methods, lastMethod);
  const canSwitch = available.length + social.length > 1;
  const hasPasskey = available.includes("passkey");
  const [step, dispatch] = useReducer(signInReducer, initialSignInStep(available, canSwitch));
  const { pending, error, message, setMessage, setError, run, navigate, reset } = useAuthAction(FAILED, initialError);

  const autofill = hasPasskey && step.name === "method" && (step.method === "email-password" || step.method === "otp");
  useEffect(() => {
    if (!autofill || typeof window.PublicKeyCredential?.isConditionalMediationAvailable !== "function") {
      return;
    }
    let active = true;
    void (async () => {
      if (!(await window.PublicKeyCredential.isConditionalMediationAvailable()) || !active) return;
      const result = await authClient.signIn.passkey({ autoFill: true });
      if (active && result && !result.error) {
        navigate(continuePath("passkey", returnTo));
      }
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [autofill, navigate, returnTo]);

  if (!configured) {
    return <SetupRequired title="Sign-in needs a database" />;
  }

  const go = (authenticator: Authenticator) => navigate(continuePath(authenticator, returnTo));
  const show = (next: SignInStep) => dispatch({ type: "show", step: next });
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
        await authClient.signIn.social({
          provider: provider.provider,
          callbackURL: continuePath(provider.authenticator, returnTo),
          errorCallbackURL: authPageHref("/sign-in", clientId, returnTo),
        }),
        FAILED,
      );
      return NAVIGATING;
    });

  const signInWithPasskey = (authenticator: Authenticator) =>
    run(async () => {
      unwrap(await authClient.signIn.passkey(), FAILED);
      return go(authenticator);
    });

  const sendCode = (email: string, purpose: "sign-in" | "reset", round = 0) =>
    run(async () => {
      const { match, cooldown } = await startChallenge({ email, purpose, clientId });
      show(purpose === "reset" ? { name: "reset-code", email, cooldown, round } : { name: "otp-code", email, match, cooldown, round });
    });

  const settle = (purpose: "sign-in" | "reset", result: ChallengeResult) => {
    if (result.status === "proof-required") {
      show({ name: "ownership", purpose, proof: result });
      return;
    }
    if (purpose === "reset") {
      show({ name: "reset-password" });
      return;
    }
    return go("otp");
  };

  function renderStep(current: SignInStep) {
    switch (current.name) {
      case "choose": {
        const choices = (list: SignInMethod[]) => (
          <MethodChoices
            choices={list.map((method) => ({
              id: method,
              title: SIGN_IN_METHOD_COPY[method].title,
              detail: SIGN_IN_METHOD_COPY[method].detail,
              badge: method === lastMethod ? "Last used" : undefined,
            }))}
            onSelect={(method) => {
              if (pending) return;
              reset();
              if (method === "passkey") {
                void signInWithPasskey("passkey");
                return;
              }
              dispatch({ type: "choose", method: method as SignInMethod });
            }}
          />
        );
        const appleFirst = social.some((item) => item.authenticator === "apple");
        const lead = hasPasskey && !appleFirst ? available.slice(0, 1) : [];
        const rest = available.slice(lead.length);
        return (
          <>
            {lead.length > 0 ? choices(lead) : null}
            <SocialButtons social={social} pending={pending} onSelect={signInWithSocial} lastMethod={lastMethod} />
            {social.length > 0 && rest.length > 0 ? <OrDivider /> : null}
            {choices(rest)}
          </>
        );
      }
      case "method":
        if (current.method === "email-password") {
          return (
            <PasswordForm
              pending={pending}
              onBack={startOver}
              initialEmail={loginHint}
              passkeyAutofill={hasPasskey}
              onSubmit={signInWithPassword}
              after={
                <LinkButton
                  onClick={() => {
                    reset();
                    show({ name: "reset-email" });
                  }}
                >
                  Forgot password?
                </LinkButton>
              }
            />
          );
        }
        if (current.method === "email-authenticator") {
          return (
            <AuthenticatorForm
              pending={pending}
              onBack={startOver}
              initialEmail={loginHint}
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
              initialEmail={loginHint}
              passkeyAutofill={hasPasskey}
              onSubmit={(email) => sendCode(email, "sign-in")}
            />
          );
        }
        return <PasskeyStep pending={pending} onBack={startOver} onContinue={() => signInWithPasskey("passkey")} />;
      case "reset-email":
        return <OtpEmailForm pending={pending} onBack={startOver} initialEmail={loginHint} onSubmit={(email) => sendCode(email, "reset")} />;
      case "otp-code":
      case "reset-code": {
        const purpose = current.name === "reset-code" ? "reset" : "sign-in";
        const round = current.round ?? 0;
        return (
          <EmailCodeStep
            key={`${current.name}-${round}`}
            id="otp-code"
            pending={pending}
            cooldown={current.cooldown ?? 0}
            match={current.name === "otp-code" ? (current.match ?? null) : null}
            onBack={startOver}
            onResend={() => void sendCode(current.email, purpose, round + 1)}
            onSubmit={(code) => void run(async () => settle(purpose, await verifyChallenge(purpose, code)))}
            onApproved={(result) => void settle(purpose, result)}
            onError={setError}
          />
        );
      }
      case "ownership":
        return <OwnershipStep purpose={current.purpose} proof={current.proof} pending={pending} run={run} onBack={startOver} onDone={(result) => settle(current.purpose, result)} />;
      case "reset-password":
        return (
          <NewPasswordForm
            pending={pending}
            onSubmit={(password) =>
              void run(async () => {
                await resetPassword(password);
                dispatch({ type: "choose", method: "email-password" });
                setMessage("Your password was changed. Sign in with the new one.");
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
              <LinkButton
                onClick={() => {
                  reset();
                  dispatch({ type: "toggle-backup" });
                }}
              >
                {backup ? "Use an authenticator code" : "Use a backup code"}
              </LinkButton>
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
          <div className="flex flex-col gap-2">
            <AuthCrossLink prompt="Don't have an account?" href={authPageHref("/sign-up", clientId, returnTo)} label="Sign up" />
            <AuthCrossLink prompt="Child account?" href={authPageHref("/sign-in/child", clientId, returnTo)} label="Child sign-in" />
          </div>
        }
      >
        <AuthNotices error={error} message={message} />
        {available.length === 0 && social.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">Sign-in is not available right now.</p>
        ) : (
          renderStep(step)
        )}
        <CancelSignIn returnTo={returnTo} />
      </AuthCard>
      <AuthPolicies />
    </AuthScreen>
  );
}
