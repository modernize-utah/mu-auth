"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthenticatorEnrollment } from "@/components/auth/authenticator-enrollment";
import { AuthPolicies, AuthScreen, OrDivider, PortalMark, authControlClass, authSubmitClass } from "@/components/auth/auth-screen";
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

const methodLabels: Record<SignUpMethod, string> = {
  password: "Use email and password",
  code: "Email me a code",
  device: "Use this device",
  key: "Use a security key",
  authenticator: "Use an authenticator app",
};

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

function description(method: SignUpMethod, title: string) {
  if (method === "password") {
    return `Use this identity to sign in to ${title}. A password must be 12 to 128 characters.`;
  }
  if (method === "code") {
    return `Use this identity to sign in to ${title}. We'll email you a code.`;
  }
  if (method === "device") {
    return `Use this identity to sign in to ${title}. This device will ask for a biometric check or PIN.`;
  }
  if (method === "key") {
    return `Use this identity to sign in to ${title}. Have your security key ready.`;
  }
  return `Use this identity to sign in to ${title}. After a password, we'll show a code for your authenticator app.`;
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
  const [method, setMethod] = useState<SignUpMethod>("password");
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
  const alternates = (Object.keys(methodLabels) as SignUpMethod[]).filter((item) => item !== method);

  if (!configured) {
    return <SetupRequired title="Sign-up needs a database" />;
  }

  function chooseMethod(next: SignUpMethod) {
    setMethod(next);
    setError(null);
    setMessage(null);
    setEnrollment(null);
  }

  return (
    <AuthScreen>
      <Card className="w-full gap-0 rounded-2xl py-0 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.45)] ring-foreground/5">
        <CardHeader className="justify-items-center px-5 pt-8 pb-2 text-center sm:px-8">
          <PortalMark imageUrl={null} title={title} />
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">Create your account</h1>
          </CardTitle>
          <CardDescription className="text-balance">{description(method, title)}</CardDescription>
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
                void authClient.twoFactor.verifyTotp({ code: appCode }).then((result) => {
                  if (result.error) {
                    setError(errorText(result.error, "That code was not accepted."));
                    setPending(false);
                    return;
                  }
                  router.push(continuePath(returnTo, "email-password"));
                });
              }}
            />
          ) : (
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
                {method === "code" && !code ? "Email me a code" : "Continue"}
              </Button>
            </form>
          )}
          {enrollment ? null : (
            <div className="flex flex-col items-center">
              {alternates.map((item) => (
                <Button key={item} type="button" variant="link" className="h-auto px-1 py-1 text-sm" onClick={() => chooseMethod(item)}>
                  {methodLabels[item]}
                </Button>
              ))}
            </div>
          )}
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
