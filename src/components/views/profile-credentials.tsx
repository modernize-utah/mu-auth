"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";
import { passkeyLabel, passkeyProviderName } from "@/lib/passkey-label";

type PasskeyRow = {
  id: string;
  name: string | null;
  deviceType: string;
  backedUp?: boolean;
  aaguid?: string | null;
  createdAt: string | null;
};

function errorText(error: { message?: string } | null, fallback: string) {
  const message = error?.message || fallback;
  if (message === "Unauthorized") {
    return "Your sign-in expired. Sign out, sign in again, and try once more.";
  }
  return message;
}

export function ProfileCredentials({
  passkeys,
  onChanged,
}: {
  passkeys: PasskeyRow[];
  onChanged: () => Promise<void>;
}) {
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function addPasskey(attachment: "platform" | "cross-platform", name: string) {
    setPending(true);
    setPasskeyError(null);
    const result = await authClient.passkey.addPasskey({ name, authenticatorAttachment: attachment });
    if (result.error) {
      setPasskeyError(errorText(result.error, "Could not add the passkey."));
      setPending(false);
      return;
    }
    setPending(false);
    await onChanged();
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Passkeys</CardTitle>
          <CardDescription>This device uses a biometric check or PIN. A security key is a separate device.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {passkeyError ? (
            <p role="alert" className="text-sm text-destructive">
              {passkeyError}
            </p>
          ) : null}
          {passkeys.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : null}
          <ul className="flex flex-col gap-2">
            {passkeys.map((passkey) => {
              const label = passkeyLabel(passkey);
              const provider = passkeyProviderName(passkey);
              return (
                <li key={passkey.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex flex-col">
                    <span>{label}</span>
                    {provider && provider !== label ? <span className="text-muted-foreground">{provider}</span> : null}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      setPending(true);
                      setPasskeyError(null);
                      void authClient.passkey.deletePasskey({ id: passkey.id }).then(async (result) => {
                        if (result.error) {
                          setPasskeyError(errorText(result.error, "Could not remove the passkey."));
                          setPending(false);
                          return;
                        }
                        setPending(false);
                        await onChanged();
                      });
                    }}
                  >
                    Remove {label}
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={() => void addPasskey("platform", "This device")}>
              Add this device
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => void addPasskey("cross-platform", "Security key")}>
              Add a security key
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
