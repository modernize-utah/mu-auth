"use client";

import { useState } from "react";
import { QrCode } from "@/components/auth/qr-code";
import { CopyButton } from "@/components/copy-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authenticatorSecret } from "@/lib/two-factor";
import { authControlClass, authSubmitClass } from "@/components/auth/auth-screen";

export function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Save these backup codes now. They will not be shown again.</p>
      <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
        {codes.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <div>
        <CopyButton value={codes.join("\n")} label="backup codes" />
      </div>
    </div>
  );
}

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
      {totpURI.startsWith("otpauth://") ? (
        <Button asChild variant="outline" className={authSubmitClass}>
          <a href={totpURI}>Open authenticator app</a>
        </Button>
      ) : null}
      {secret ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm break-all">
            <span className="text-muted-foreground">Manual entry: </span>
            <span className="font-mono">{secret}</span>
          </p>
          <CopyButton value={secret} label="setup key" />
        </div>
      ) : null}
      {backupCodes.length > 0 ? <BackupCodes codes={backupCodes} /> : null}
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
