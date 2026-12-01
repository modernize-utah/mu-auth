"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { hasIdentityName, hasIdentityUsername } from "@/lib/identity";

export function FinishIdentityPanel({
  name,
  email,
  username,
  providerLabel,
  destination,
}: {
  name: string;
  email: string;
  username: string;
  providerLabel: string | null;
  destination: string;
}) {
  const router = useRouter();
  const [nextName, setNextName] = useState(name);
  const [nextUsername, setNextUsername] = useState(username);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <main id="main" className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1 className="text-base leading-snug font-medium">Finish your identity</h1>
          </CardTitle>
          <CardDescription>
            {providerLabel ? `${providerLabel} confirmed ${email}.` : `${email} is confirmed.`} Add the details this
            portal still needs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmedName = nextName.trim();
              const trimmedUsername = nextUsername.trim();
              if (!hasIdentityName(trimmedName)) {
                setError("Name is required and must be 80 characters or fewer");
                return;
              }
              if (!hasIdentityUsername(trimmedUsername)) {
                setError("Username must be 3 to 30 letters, numbers, dots, or underscores");
                return;
              }
              setPending(true);
              setError(null);
              void authClient.isUsernameAvailable({ username: trimmedUsername }).then(async (availability) => {
                if (availability.error) {
                  setError(availability.error.message || "Could not check that username");
                  setPending(false);
                  return;
                }
                if (!availability.data?.available) {
                  setError("That username is already taken");
                  setPending(false);
                  return;
                }
                const result = await authClient.updateUser({
                  name: trimmedName,
                  username: trimmedUsername,
                });
                if (result.error) {
                  setError(result.error.message || "Could not save your identity");
                  setPending(false);
                  return;
                }
                router.push(destination);
              });
            }}
          >
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finish-email">Email</Label>
              <Input id="finish-email" value={email} readOnly />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finish-name">Name</Label>
              <Input
                id="finish-name"
                autoComplete="name"
                required
                maxLength={80}
                value={nextName}
                onChange={(event) => setNextName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finish-username">Username</Label>
              <Input
                id="finish-username"
                autoComplete="username"
                required
                minLength={3}
                maxLength={30}
                value={nextUsername}
                onChange={(event) => setNextUsername(event.target.value)}
              />
            </div>
            <Button type="submit" disabled={pending}>
              Continue
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
