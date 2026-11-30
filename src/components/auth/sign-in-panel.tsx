"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SetupRequired } from "@/components/setup-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authClient } from "@/lib/auth-client";
import type { Authenticator } from "@/lib/providers";

type AuthError = { message?: string } | null;

function errorText(error: AuthError) {
  return error?.message || "Sign-in failed. Try again.";
}

function continuePath(authenticator: string, returnTo: string | null) {
  const params = new URLSearchParams({ authenticator });
  if (returnTo) {
    params.set("return_to", returnTo);
  }
  return `/auth/continue?${params.toString()}`;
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
}: {
  configured: boolean;
  title: string;
  description: string;
  imageUrl: string | null;
  returnTo: string | null;
  clientId: string | null;
  methods: Authenticator[];
  social: Array<{ authenticator: Authenticator; provider: string; label: string }>;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  const tabs = [
    methods.includes("email-password") ? { id: "email", label: "Email" } : null,
    methods.includes("username-password") ? { id: "username", label: "Username" } : null,
    methods.includes("otp") ? { id: "code", label: "Email code" } : null,
    methods.includes("magic-link") ? { id: "link", label: "Magic link" } : null,
  ].filter((tab) => tab !== null);
  const signUpHref = clientId
    ? `/sign-up?client_id=${encodeURIComponent(clientId)}${returnTo ? `&return_to=${encodeURIComponent(returnTo)}` : ""}`
    : "/sign-up";

  return (
    <main id="main" className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          {imageUrl ? <img src={imageUrl} alt="" className="mb-2 h-12 w-12 rounded-md object-cover" /> : null}
          <CardTitle>
            <h1 className="text-base leading-snug font-medium">Sign in to {title}</h1>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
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
          {tabs.length > 0 ? (
            <Tabs defaultValue={tabs[0]?.id}>
              <TabsList>
                {tabs.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id}>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {methods.includes("email-password") ? (
                <TabsContent value="email">
                  <form
                    className="flex flex-col gap-3 pt-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      begin();
                      void authClient.signIn
                        .email({ email, password, callbackURL: continuePath("email-password", returnTo) })
                        .then((result) => finish(result, "email-password"));
                    }}
                  >
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="sign-in-email">Email</Label>
                      <Input
                        id="sign-in-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="sign-in-password">Password</Label>
                      <Input
                        id="sign-in-password"
                        type="password"
                        autoComplete="current-password"
                        minLength={12}
                        required
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={pending}>
                      Sign in
                    </Button>
                  </form>
                </TabsContent>
              ) : null}
              {methods.includes("username-password") ? (
                <TabsContent value="username">
                  <form
                    className="flex flex-col gap-3 pt-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      begin();
                      void authClient.signIn
                        .username({ username, password, callbackURL: continuePath("username-password", returnTo) })
                        .then((result) => finish(result, "username-password"));
                    }}
                  >
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="sign-in-username">Username</Label>
                      <Input
                        id="sign-in-username"
                        autoComplete="username"
                        required
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="username-password">Password</Label>
                      <Input
                        id="username-password"
                        type="password"
                        autoComplete="current-password"
                        minLength={12}
                        required
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={pending}>
                      Sign in
                    </Button>
                  </form>
                </TabsContent>
              ) : null}
              {methods.includes("magic-link") ? (
                <TabsContent value="link">
                  <form
                    className="flex flex-col gap-3 pt-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      begin();
                      void authClient.signIn
                        .magicLink({ email, callbackURL: continuePath("magic-link", returnTo) })
                        .then((result) => {
                          if (result.error) {
                            setError(errorText(result.error));
                            return;
                          }
                          setMessage("If that email can receive mail, the link is on its way. Local log delivery prints it in the server console.");
                        })
                        .finally(() => setPending(false));
                    }}
                  >
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="magic-email">Email</Label>
                      <Input
                        id="magic-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={pending}>
                      Email me a link
                    </Button>
                  </form>
                </TabsContent>
              ) : null}
              {methods.includes("otp") ? (
                <TabsContent value="code">
                  <form
                    className="flex flex-col gap-3 pt-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      begin();
                      const sent = code
                        ? authClient.signIn.emailOtp({ email, otp: code }).then((result) => finish(result, "otp"))
                        : authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }).then((result) => {
                            if (result.error) {
                              setError(errorText(result.error));
                              return;
                            }
                            setMessage("Enter the code from your email. Local log delivery prints it in the server console.");
                            setPending(false);
                          });
                      void sent;
                    }}
                  >
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="otp-email">Email</Label>
                      <Input
                        id="otp-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="otp-code">Code</Label>
                      <Input
                        id="otp-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={pending}>
                      {code ? "Sign in with code" : "Email me a code"}
                    </Button>
                  </form>
                </TabsContent>
              ) : null}
            </Tabs>
          ) : (
            <p className="text-sm text-muted-foreground">This application has not enabled a sign-in method yet.</p>
          )}
          {social.map((provider) => (
            <Button
              key={provider.authenticator}
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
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
                  });
              }}
            >
              Continue with {provider.label}
            </Button>
          ))}
          <p className="text-sm text-muted-foreground">
            New here?{" "}
            <Link href={signUpHref} className="underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
