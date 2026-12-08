"use client";

import { useState } from "react";
import { QrCode } from "@/components/auth/qr-code";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authenticatorSecret } from "@/lib/two-factor";
import { authControlClass, authSubmitClass } from "@/components/auth/auth-screen";

export function AuthenticatorEnrollment({
  totpURI,
  backupCodes,
  pending,
  error,
  submitLabel,
  onVerify,
}: {
  totpURI: string;
  backupCodes: string[];
  pending: boolean;
  error: string | null;
  submitLabel: string;
  onVerify: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const secret = authenticatorSecret(totpURI);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onVerify(code.trim());
      }}
    >
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Scan this code with your authenticator app, then enter the 6-digit code it shows.
      </p>
      <QrCode value={totpURI} />
      {secret ? (
        <p className="text-sm break-all">
          <span className="text-muted-foreground">Manual entry: </span>
          <span className="font-mono">{secret}</span>
        </p>
      ) : null}
      {backupCodes.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">Save these backup codes now. They will not be shown again.</p>
          <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
            {backupCodes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="authenticator-setup-code">Authenticator code</Label>
        <Input
          id="authenticator-setup-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
          className={authControlClass}
        />
      </div>
      <Button type="submit" disabled={pending || code.trim().length === 0} className={authSubmitClass}>
        {submitLabel}
      </Button>
    </form>
  );
}
