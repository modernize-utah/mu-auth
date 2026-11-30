"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";

export function PasskeyCard() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Passkey</CardTitle>
        <CardDescription>
          Register this device so later sign-ins can use the system biometric prompt or device PIN.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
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
        <Button
          type="button"
          disabled={pending}
          onClick={() => {
            setPending(true);
            setError(null);
            setMessage(null);
            void authClient.passkey
              .addPasskey({ name: "This device" })
              .then((result) => {
                if (result?.error) {
                  setError(result.error.message || "The passkey was not saved.");
                  return;
                }
                setMessage("This device can sign in with a passkey.");
              })
              .catch(() => setError("The passkey was not saved."))
              .finally(() => setPending(false));
          }}
        >
          Register this device
        </Button>
      </CardContent>
    </Card>
  );
}
