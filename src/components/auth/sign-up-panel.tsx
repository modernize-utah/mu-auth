"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthenticatorEnrollment } from "@/components/auth/authenticator-enrollment";
import { AuthPolicies, AuthScreen, OrDivider, PortalMark, authControlClass, authSubmitClass } from "@/components/auth/auth-screen";
import { ChooseAnotherWay, MethodChoices, type MethodChoice } from "@/components/auth/method-choices";
import { SocialButtons, type SocialChoice } from "@/components/auth/social-buttons";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { passkeySignUpContext } from "@/lib/passkey-signup";
import { readAuthenticatorEnrollment } from "@/lib/two-factor";

type AuthError = { message?: string } | null;
type SignUpMethod = "password" | "code" | "device" | "key" | "authenticator";

const methodChoices: MethodChoice[] = [
  { id: "password", title: "Use email and password", detail: "Create a password you can type next time." },
  { id: "code", title: "Email me a code", detail: "We'll email you a code. No password." },
  { id: "device", title: "Use this device", detail: "Face ID, Touch ID, Windows Hello, or this device's PIN." },
  { id: "key", title: "Use a security key", detail: "A hardware key you plug in or tap." },
  { id: "authenticator", title: "Use an authenticator app", detail: "Create a password and scan a QR code. Either one can sign you in." },
];

const methodLabels = Object.fromEntries(methodChoices.map((choice) => [choice.id, choice.title])) as Record<SignUpMethod, string>;

function continuePath(returnTo: string | null, authenticator: "email-password" | "otp" | "passkey") {
  const params = new URLSearchParams({ authenticator });
  if (returnTo) {
    params.set("return_to", returnTo);
  }
  return `/auth/continue?${params.toString()}`;
}

function errorText(error: AuthError, fallback: string) {
  return error?.message || fallback;
}

function stepDescription(method: SignUpMethod) {
  if (method === "password") {
    return "Enter your name, email, and a password. A password must be 12 to 128 characters.";
  }
  if (method === "code") {
    return "Enter your name and email. We'll email you a code.";
  }
  if (method === "device") {
    return "Enter your name and email. This device will ask for a biometric check or PIN.";
  }
  if (method === "key") {
    return "Enter your name and email. Have your security key ready.";
  }
  return "Enter your name, email, and a password. The next screen adds an authenticator app you can use with your email.";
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
  const router = useRouter();
  const [method, setMethod] = useState<SignUpMethod | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const signInHref = clientId
    ? `/sign-in?client_id=${encodeURIComponent(clientId)}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`
    : "/sign-in";
  if (!configured) {
    return <SetupRequired title="Sign-up needs a database" />;
  }

  function chooseMethod(next: string) {
    setMethod(next as SignUpMethod);
    setError(null);
    setMessage(null);
    setEnrollment(null);
  }

  function startOver() {
    setMethod(null);
    setError(null);
    setMessage(null);
    setEnrollment(null);
  }

  const heading = enrollment ? "Set up your authenticator app" : method ? methodLabels[method] : "Create your account";
  const summary = enrollment
    ? "Your account is created. Finish this step to sign in."
    : method
      ? stepDescription(method)
      : `Choose one way to create your account for ${title}.`;

  return (
    <AuthScreen>
      <Card className="w-full gap-0 rounded-2xl py-0 shadow-[0_24px_60px_-28px_rgba(19,26,42,0.45)] ring-foreground/5">
        <CardHeader className="justify-items-center px-5 pt-8 pb-2 text-center sm:px-8">
          <PortalMark imageUrl={null} title={title} />
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">{heading}</h1>
          </CardTitle>
          <CardDescription className="text-balance">{summary}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-5 pt-4 pb-6 sm:px-8">
          {error && !enrollment ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className="text-sm text-muted-foreground">
              {message}
            </p>
          ) : null}
          {method || enrollment ? null : (
            <>
              <SocialButtons
                social={social}
                pending={pending}
                onSelect={(provider) => {
                  setPending(true);
                  void authClient.signIn.social({
                    provider: provider.provider,
                    callbackURL: `/auth/continue?authenticator=${provider.authenticator}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`,
                  });
                }}
              />
              {social.length > 0 ? <OrDivider /> : null}
              <MethodChoices choices={methodChoices} onSelect={chooseMethod} />
            </>
          )}
          {enrollment ? (
            <AuthenticatorEnrollment
              totpURI={enrollment.totpURI}
              backupCodes={enrollment.backupCodes}
              pending={pending}
              error={error}
              submitLabel="Continue"
              onVerify={(appCode) => {
                setPending(true);
                setError(null);
                void authClient.twoFactor.verifyTotp({ code: appCode }).then(async (result) => {
                  if (result.error) {
                    setError(errorText(result.error, "That code was not accepted."));
                    setPending(false);
                    return;
                  }
                  await fetch("/api/bff/profile/factors", {
                    method: "PATCH",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({
                      singleFactors: ["email-password", "provider", "otp", "email-authenticator"],
                      secondFactor: null,
                    }),
                  });
                  router.push(continuePath(returnTo, "email-password"));
                });
              }}
            />
          ) : method ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setPending(true);
                setError(null);
                setMessage(null);
                if (method === "password" || method === "authenticator") {
                  void authClient.signUp
                    .email({
                      name,
                      email,
                      password,
                      callbackURL: continuePath(returnTo, "email-password"),
                    })
                    .then(async (result) => {
                      if (result.error) {
                        setError(errorText(result.error, "Could not create the account."));
                        setPending(false);
                        return;
                      }
                      if (method === "password") {
                        router.push(continuePath(returnTo, "email-password"));
                        return;
                      }
                      const enabled = await authClient.twoFactor.enable({ password, issuer: "Modernize Utah" });
                      const next = readAuthenticatorEnrollment(enabled.data);
                      if (enabled.error || !next) {
                        setError(errorText(enabled.error, "Could not start the authenticator app."));
                        setPending(false);
                        return;
                      }
                      setEnrollment(next);
                      setPending(false);
                    });
                  return;
                }
                if (method === "device" || method === "key") {
                  void authClient.passkey
                    .addPasskey({
                      name: method === "device" ? "This device" : "Security key",
                      authenticatorAttachment: method === "device" ? "platform" : "cross-platform",
                      context: passkeySignUpContext(name, email),
                      createSession: true,
                    })
                    .then((result) => {
                      if (result.error) {
                        setError(errorText(result.error, "Could not create the passkey."));
                        setPending(false);
                        return;
                      }
                      router.push(continuePath(returnTo, "passkey"));
                    });
                  return;
                }
                const sent = code
                  ? authClient.signIn.emailOtp({ email, otp: code, name }).then((result) => {
                      if (result.error) {
                        setError(errorText(result.error, "Could not create the account."));
                        setPending(false);
                        return;
                      }
                      router.push(continuePath(returnTo, "otp"));
                    })
                  : authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }).then((result) => {
                      if (result.error) {
                        setError(errorText(result.error, "Could not send the code."));
                        setPending(false);
                        return;
                      }
                      setMessage("Enter the code from your email. Local log delivery prints it in the server console.");
                      setPending(false);
                    });
                void sent;
              }}
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="sign-up-name">Name</Label>
                <Input id="sign-up-name" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} className={authControlClass} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="sign-up-email">Email address</Label>
                <Input
                  id="sign-up-email"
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
              </div>
              {method === "password" || method === "authenticator" ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="sign-up-password">Password</Label>
                  <Input
                    id="sign-up-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={authControlClass}
                  />
                </div>
              ) : null}
              {method === "code" ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="sign-up-code">Code</Label>
                  <Input
                    id="sign-up-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    className={authControlClass}
                  />
                </div>
              ) : null}
              <Button type="submit" disabled={pending} className={authSubmitClass}>
                {method === "code" && !code ? "Email me a code" : method === "password" || method === "authenticator" ? "Create account" : "Continue"}
              </Button>
              <ChooseAnotherWay onClick={startOver} />
            </form>
          ) : null}
        </CardContent>
        <CardFooter className="justify-center px-5 py-4 text-center text-sm text-muted-foreground sm:px-8">
          <p>
            Already have an account?{" "}
            <Link href={signInHref} className="font-medium text-foreground underline-offset-4 hover:underline">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
      <AuthPolicies />
    </AuthScreen>
  );
}
