"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { hasIdentityName } from "@/lib/identity";

export function FinishIdentityPanel({
  name,
  email,
  providerLabel,
  destination,
}: {
  name: string;
  email: string;
  providerLabel: string | null;
  destination: string;
}) {
  const router = useRouter();
  const [nextName, setNextName] = useState(name);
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
            {providerLabel ? `${providerLabel} confirmed ${email}.` : `${email} is confirmed.`} Add the name this
            portal still needs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmedName = nextName.trim();
              if (!hasIdentityName(trimmedName)) {
                setError("Name is required and must be 80 characters or fewer");
                return;
              }
              setPending(true);
              setError(null);
              void authClient.updateUser({ name: trimmedName }).then((result) => {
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
            <Button type="submit" disabled={pending}>
              Continue
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
