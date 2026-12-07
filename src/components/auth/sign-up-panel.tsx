"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthPolicies, AuthScreen, OrDivider, PortalMark, authControlClass, authSubmitClass } from "@/components/auth/auth-screen";
import { SocialButtons, type SocialChoice } from "@/components/auth/social-buttons";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

function continuePath(returnTo: string | null) {
  const params = new URLSearchParams({ authenticator: "email-password" });
  if (returnTo) {
    params.set("return_to", returnTo);
  }
  return `/auth/continue?${params.toString()}`;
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
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const signInHref = clientId
    ? `/sign-in?client_id=${encodeURIComponent(clientId)}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`
    : "/sign-in";

  if (!configured) {
    return <SetupRequired title="Sign-up needs a database" />;
  }

  return (
    <AuthScreen>
      <Card className="w-full gap-0 rounded-2xl py-0 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.45)] ring-foreground/5">
        <CardHeader className="justify-items-center px-5 pt-8 pb-2 text-center sm:px-8">
          <PortalMark imageUrl={null} title={title} />
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">Create your account</h1>
          </CardTitle>
          <CardDescription className="text-balance">
            Use this identity to sign in to {title}. A password must be 12 to 128 characters.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-5 pt-4 pb-6 sm:px-8">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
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
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setPending(true);
              setError(null);
              void authClient.signUp
                .email({
                  name,
                  email,
                  password,
                  username,
                  callbackURL: continuePath(returnTo),
                })
                .then((result) => {
                  if (result.error) {
                    setError(result.error.message || "Could not create the account.");
                    setPending(false);
                    return;
                  }
                  router.push(continuePath(returnTo));
                });
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="sign-up-name">Name</Label>
              <Input id="sign-up-name" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} className={authControlClass} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sign-up-username">Username</Label>
              <Input
                id="sign-up-username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                minLength={3}
                maxLength={30}
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className={authControlClass}
              />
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
            <Button type="submit" disabled={pending} className={authSubmitClass}>
              Continue
            </Button>
          </form>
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
