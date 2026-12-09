"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthPolicies, AuthScreen, OrDivider, PortalMark, authControlClass, authSubmitClass } from "@/components/auth/auth-screen";
import { ChooseAnotherWay, MethodChoices, type MethodChoice } from "@/components/auth/method-choices";
import { SocialButtons, type SocialChoice } from "@/components/auth/social-buttons";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import type { Authenticator } from "@/lib/providers";
import { needsTwoFactor, readSecondFactor } from "@/lib/two-factor";

type AuthError = { message?: string } | null;
type LocalMethod = "email" | "code" | "passkey" | "authenticator";

const methodCopy: Record<LocalMethod, { title: string; detail: string; step: string }> = {
  email: {
    title: "Use email and password",
    detail: "Type the email and password for this account.",
    step: "Enter the email and password for your account.",
  },
  code: {
    title: "Email me a code",
    detail: "We'll email you a code.",
    step: "Enter your email. We'll email you a code.",
  },
  passkey: {
    title: "Use a passkey",
    detail: "This device or a security key you already set up.",
    step: "Your browser will ask for a passkey on this device or a security key.",
  },
  authenticator: {
    title: "Use an authenticator app",
    detail: "Email and a code from an app.",
    step: "Enter your email and the 6-digit code from your authenticator app.",
  },
};

function errorText(error: AuthError, fallback = "Sign-in failed. Try again.") {
  return error?.message || fallback;
}

function continuePath(authenticator: string, returnTo: string | null) {
  const params = new URLSearchParams({ authenticator });
  if (returnTo) {
    params.set("return_to", returnTo);
  }
  return `/auth/continue?${params.toString()}`;
}

function localMethods(methods: Authenticator[]): LocalMethod[] {
  const next: LocalMethod[] = [];
  if (methods.includes("email-password")) {
    next.push("email");
  }
  if (methods.includes("otp")) {
    next.push("code");
  }
  if (methods.includes("passkey")) {
    next.push("passkey");
  }
  if (methods.includes("email-authenticator")) {
    next.push("authenticator");
  }
  return next;
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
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
  const router = useRouter();
  const available = localMethods(methods);
  const canSwitch = available.length + social.length > 1;
  const [method, setMethod] = useState<LocalMethod | null>(canSwitch ? null : (available[0] ?? null));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [appCode, setAppCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [challenge, setChallenge] = useState(false);
  const [secondFactor, setSecondFactor] = useState<"otp" | "passkey" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [pending, setPending] = useState(false);

  if (!configured) {
    return <SetupRequired title="Sign-in needs a database" />;
  }

  function begin() {
    setPending(true);
    setError(null);
    setMessage(null);
  }

  function finish(result: { error: AuthError }, authenticator: Authenticator) {
    if (result.error) {
      setError(errorText(result.error));
      setPending(false);
      return;
    }
    router.push(continuePath(authenticator, returnTo));
  }

  function report(caught: unknown) {
    setError(caught instanceof Error && caught.message ? caught.message : "Sign-in failed. Try again.");
    setPending(false);
  }

  function settle(promise: Promise<{ error: AuthError }>, authenticator: Authenticator) {
    void promise.then((result) => finish(result, authenticator)).catch(report);
  }

  function chooseMethod(next: string) {
    setMethod(next as LocalMethod);
    setChallenge(false);
    setSecondFactor(null);
    setUseBackup(false);
    setAppCode("");
    setCode("");
    setCodeSent(false);
    setError(null);
    setMessage(null);
  }

  function startOver() {
    setMethod(null);
    setChallenge(false);
    setSecondFactor(null);
    setUseBackup(false);
    setAppCode("");
    setCode("");
    setCodeSent(false);
    setError(null);
    setMessage(null);
  }

  function afterPassword(result: { data: unknown; error: AuthError }) {
    if (result.error) {
      setError(errorText(result.error));
      setPending(false);
      return;
    }
    if (needsTwoFactor(result.data)) {
      setChallenge(true);
      setPending(false);
      return;
    }
    const step = readSecondFactor(result.data);
    if (step) {
      setSecondFactor(step);
      setMessage(step === "otp" ? "Enter the code from your email. Local log delivery prints it in the server console." : null);
      setPending(false);
      return;
    }
    router.push(continuePath("email-password", returnTo));
  }

  function startSocial(provider: SocialChoice) {
    begin();
    void authClient.signIn
      .social({
        provider: provider.provider,
        callbackURL: continuePath(provider.authenticator, returnTo),
      })
      .then((result) => {
        if (result.error) {
          setError(errorText(result.error));
          setPending(false);
        }
      })
      .catch(report);
  }

  const signUpHref = clientId
    ? `/sign-up?client_id=${encodeURIComponent(clientId)}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`
    : "/sign-up";
  const choosing = method === null && !challenge;
  const choices: MethodChoice[] = available.map((item) => ({
    id: item,
    title: methodCopy[item].title,
    detail: methodCopy[item].detail,
  }));
  const passwordForm = method === "email" && !challenge && !secondFactor;
  const authenticatorForm = method === "authenticator" && !challenge && !secondFactor;
  const summary = secondFactor === "otp"
    ? "Enter the code we emailed after your password."
    : secondFactor === "passkey"
      ? "Use the passkey for this account."
        : challenge
        ? useBackup
          ? "Enter one of the backup codes you saved."
          : "Enter the 6-digit code from your authenticator app."
        : method === "code" && codeSent
          ? "Enter the code from your email. Local log delivery prints it in the server console."
          : method
            ? methodCopy[method].step
            : description;

  return (
    <AuthScreen>
      <Card className="w-full gap-0 rounded-2xl py-0 shadow-[0_24px_60px_-28px_rgba(19,26,42,0.45)] ring-foreground/5">
        <CardHeader className="justify-items-center px-5 pt-8 pb-2 text-center sm:px-8">
          <PortalMark imageUrl={imageUrl} title={title} />
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">
              {secondFactor === "otp"
                ? "Enter the email code"
                : secondFactor === "passkey"
                  ? "Confirm with your passkey"
                    : challenge
                    ? useBackup
                      ? "Enter a backup code"
                      : "Enter your authenticator code"
                    : method === "code" && codeSent
                      ? "Enter your code"
                      : method
                        ? methodCopy[method].title
                        : `Sign in to ${title}`}
            </h1>
          </CardTitle>
          <CardDescription className="text-balance">{summary}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-5 pt-4 pb-6 sm:px-8">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className="text-sm text-muted-foreground">
              {message}
            </p>
          ) : null}
          {choosing ? (
            <>
              <SocialButtons social={social} pending={pending} onSelect={startSocial} />
              {social.length > 0 && choices.length > 0 ? <OrDivider /> : null}
              <MethodChoices choices={choices} onSelect={chooseMethod} />
            </>
          ) : null}
          {available.length === 0 && social.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground">Sign-in is not available right now.</p>
          ) : null}
          {passwordForm && method && available.includes(method) ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                begin();
                void authClient.signIn
                  .email({
                    email,
                    password,
                    callbackURL: continuePath("email-password", returnTo),
                  })
                  .then((result) => afterPassword(result))
                  .catch(report);
              }}
            >
              <Field id="sign-in-email" label="Email address">
                <Input
                  id="sign-in-email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Enter your email address"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={authControlClass}
                />
              </Field>
              <Field id="sign-in-password" label="Password">
                <Input
                  id="sign-in-password"
                  type="password"
                  autoComplete="current-password"
                  minLength={12}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={authControlClass}
                />
              </Field>
              <Button type="submit" disabled={pending} className={authSubmitClass}>
                Continue
              </Button>
              {canSwitch ? <ChooseAnotherWay onClick={startOver} /> : null}
            </form>
          ) : null}
          {authenticatorForm && available.includes("authenticator") ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                begin();
                void authClient
                  .$fetch("/sign-in/email-authenticator", {
                    method: "POST",
                    body: { email, code: appCode.trim() },
                  })
                  .then((result) => finish(result, "email-authenticator"))
                  .catch(report);
              }}
            >
              <Field id="authenticator-email" label="Email address">
                <Input
                  id="authenticator-email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Enter your email address"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={authControlClass}
                />
              </Field>
              <Field id="authenticator-code" label="Authenticator code">
                <Input
                  id="authenticator-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={appCode}
                  onChange={(event) => setAppCode(event.target.value)}
                  className={authControlClass}
                />
              </Field>
              <Button type="submit" disabled={pending || appCode.trim().length === 0} className={authSubmitClass}>
                Continue
              </Button>
              {canSwitch ? <ChooseAnotherWay onClick={startOver} /> : null}
            </form>
          ) : null}
          {secondFactor === "otp" ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                begin();
                void authClient
                  .$fetch("/sign-in/second-factor/otp", {
                    method: "POST",
                    body: { code: appCode.trim() },
                  })
                  .then((result) => finish(result, "email-password"))
                  .catch(report);
              }}
            >
              <Field id="second-factor-code" label="Email code">
                <Input
                  id="second-factor-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={appCode}
                  onChange={(event) => setAppCode(event.target.value)}
                  className={authControlClass}
                />
              </Field>
              <Button type="submit" disabled={pending || appCode.trim().length === 0} className={authSubmitClass}>
                Continue
              </Button>
            </form>
          ) : null}
          {secondFactor === "passkey" ? (
            <div className="flex flex-col gap-4">
              <Button
                type="button"
                disabled={pending}
                className={authSubmitClass}
                onClick={() => {
                  begin();
                  settle(authClient.signIn.passkey(), "email-password");
                }}
              >
                Use your passkey
              </Button>
            </div>
          ) : null}
          {challenge ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                begin();
                const verified = useBackup
                  ? authClient.twoFactor.verifyBackupCode({ code: appCode.trim() })
                  : authClient.twoFactor.verifyTotp({ code: appCode.trim() });
                settle(verified, "email-password");
              }}
            >
              <Field id="sign-in-app-code" label={useBackup ? "Backup code" : "Authenticator code"}>
                <Input
                  id="sign-in-app-code"
                  inputMode={useBackup ? "text" : "numeric"}
                  autoComplete="one-time-code"
                  required
                  value={appCode}
                  onChange={(event) => setAppCode(event.target.value)}
                  className={authControlClass}
                />
              </Field>
              <Button type="submit" disabled={pending || appCode.trim().length === 0} className={authSubmitClass}>
                Continue
              </Button>
              <Button
                type="button"
                variant="link"
                className="h-auto self-center px-1 py-1 text-sm"
                onClick={() => {
                  setUseBackup((current) => !current);
                  setAppCode("");
                  setError(null);
                }}
              >
                {useBackup ? "Use an authenticator code" : "Use a backup code"}
              </Button>
            </form>
          ) : null}
          {method === "passkey" && available.includes("passkey") && !challenge ? (
            <div className="flex flex-col gap-4">
              <Button
                type="button"
                disabled={pending}
                className={authSubmitClass}
                onClick={() => {
                  begin();
                  settle(authClient.signIn.passkey(), "passkey");
                }}
              >
                Continue
              </Button>
              {canSwitch ? <ChooseAnotherWay onClick={startOver} /> : null}
            </div>
          ) : null}
          {method === "code" && available.includes("code") && !challenge ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                begin();
                if (!codeSent) {
                  void authClient.emailOtp
                    .sendVerificationOtp({ email, type: "sign-in" })
                    .then((result) => {
                      if (result.error) {
                        setError(errorText(result.error));
                        setPending(false);
                        return;
                      }
                      setCode("");
                      setCodeSent(true);
                      setPending(false);
                    })
                    .catch(report);
                  return;
                }
                settle(authClient.signIn.emailOtp({ email, otp: code.trim() }), "otp");
              }}
            >
              {codeSent ? (
                <Field id="otp-code" label="Code">
                  <Input
                    id="otp-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    required
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    className={authControlClass}
                  />
                </Field>
              ) : (
                <Field id="otp-email" label="Email address">
                  <Input
                    id="otp-email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Enter your email address"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={authControlClass}
                  />
                </Field>
              )}
              <Button type="submit" disabled={pending || (codeSent && code.trim().length === 0)} className={authSubmitClass}>
                {codeSent ? "Continue" : "Email me a code"}
              </Button>
              {canSwitch ? <ChooseAnotherWay onClick={startOver} /> : null}
            </form>
          ) : null}
        </CardContent>
        <CardFooter className="justify-center px-5 py-4 text-center text-sm text-muted-foreground sm:px-8">
          <p>
            Don&apos;t have an account?{" "}
            <Link href={signUpHref} className="font-medium text-foreground underline-offset-4 hover:underline">
              Sign up
            </Link>
          </p>
        </CardFooter>
      </Card>
      <AuthPolicies />
    </AuthScreen>
  );
}
