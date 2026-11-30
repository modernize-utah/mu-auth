"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import type { Authenticator } from "@/lib/providers";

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
  social: Array<{ authenticator: Authenticator; provider: string; label: string }>;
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
    <main id="main" className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1 className="text-base leading-snug font-medium">Create your Modernize Utah identity</h1>
          </CardTitle>
          <CardDescription>
            Use this identity to sign in to {title}. A password must be 12 to 128 characters.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <form
            className="flex flex-col gap-3"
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
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sign-up-name">Name</Label>
              <Input id="sign-up-name" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sign-up-username">Username</Label>
              <Input
                id="sign-up-username"
                autoComplete="username"
                minLength={3}
                maxLength={30}
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sign-up-email">Email</Label>
              <Input
                id="sign-up-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sign-up-password">Password</Label>
              <Input
                id="sign-up-password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <Button type="submit" disabled={pending}>
              Create account
            </Button>
          </form>
          {social.map((provider) => (
            <Button
              key={provider.authenticator}
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setPending(true);
                void authClient.signIn.social({
                  provider: provider.provider,
                  callbackURL: `/auth/continue?authenticator=${provider.authenticator}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`,
                });
              }}
            >
              Continue with {provider.label}
            </Button>
          ))}
          <p className="text-sm text-muted-foreground">
            Already registered?{" "}
            <Link href={signInHref} className="underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
