"use client";

import { useState } from "react";
import { AuthenticatorEnrollment } from "@/components/auth/authenticator-enrollment";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { readAuthenticatorEnrollment } from "@/lib/two-factor";

type PasskeyRow = {
  id: string;
  name: string | null;
  deviceType: string;
  createdAt: string | null;
};

function passkeyLabel(passkey: PasskeyRow) {
  if (passkey.name) {
    return passkey.name;
  }
  if (passkey.deviceType === "singleDevice") {
    return "This device";
  }
  return "Passkey";
}

function errorText(error: { message?: string } | null, fallback: string) {
  const message = error?.message || fallback;
  if (message === "Unauthorized") {
    return "Your sign-in expired. Sign out, sign in again, and try once more.";
  }
  return message;
}

export function ProfileCredentials({
  twoFactorEnabled,
  passkeys,
  onChanged,
}: {
  twoFactorEnabled: boolean;
  passkeys: PasskeyRow[];
  onChanged: () => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [authenticatorError, setAuthenticatorError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [enrollment, setEnrollment] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);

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
              return (
                <li key={passkey.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>{label}</span>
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
      <Card>
        <CardHeader>
          <CardTitle>Authenticator app</CardTitle>
          <CardDescription>
            {twoFactorEnabled
              ? "Email and password sign-in asks for a code from this app."
              : "Add an authenticator app for email and password sign-in."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {enrollment ? (
            <AuthenticatorEnrollment
              totpURI={enrollment.totpURI}
              backupCodes={enrollment.backupCodes}
              pending={pending}
              error={authenticatorError}
              submitLabel="Verify"
              onVerify={(code) => {
                setPending(true);
                setAuthenticatorError(null);
                void authClient.twoFactor.verifyTotp({ code }).then(async (result) => {
                  if (result.error) {
                    setAuthenticatorError(errorText(result.error, "That code was not accepted."));
                    setPending(false);
                    return;
                  }
                  setEnrollment(null);
                  setPassword("");
                  setPending(false);
                  await onChanged();
                });
              }}
            />
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setPending(true);
                setAuthenticatorError(null);
                const secret = password ? { password } : {};
                if (twoFactorEnabled) {
                  void authClient.twoFactor.disable(secret).then(async (result) => {
                    if (result.error) {
                      setAuthenticatorError(errorText(result.error, "Could not turn off the authenticator app."));
                      setPending(false);
                      return;
                    }
                    setPassword("");
                    setPending(false);
                    await onChanged();
                  });
                  return;
                }
                void authClient.twoFactor.enable({ ...secret, issuer: "Modernize Utah" }).then((result) => {
                  const next = readAuthenticatorEnrollment(result.data);
                  if (result.error || !next) {
                    setAuthenticatorError(errorText(result.error, "Could not start the authenticator app."));
                    setPending(false);
                    return;
                  }
                  setEnrollment(next);
                  setPending(false);
                });
              }}
            >
              {authenticatorError ? (
                <p role="alert" className="text-sm text-destructive">
                  {authenticatorError}
                </p>
              ) : null}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="authenticator-password">Password</Label>
                <Input
                  id="authenticator-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <p className="text-sm text-muted-foreground">Required when this identity has a password.</p>
              </div>
              <Button type="submit" className="w-fit" disabled={pending}>
                {twoFactorEnabled ? "Turn off authenticator app" : "Set up authenticator app"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </>
  );
}
