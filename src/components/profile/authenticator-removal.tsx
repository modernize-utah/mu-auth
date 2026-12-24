"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { PasswordField } from "@/components/auth/auth-fields";
import { Button } from "@/components/ui/button";

export function AuthenticatorRemoval({
  hasPassword,
  pending,
  onRemove,
}: {
  hasPassword: boolean;
  pending: boolean;
  onRemove: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setConfirming(true);
      }}
    >
      <p className="text-sm text-muted-foreground">
        Removing the app turns off email and authenticator, and a second step that uses the app.
      </p>
      {hasPassword ? (
        <PasswordField id="factor-remove-password" autoComplete="current-password" required={false} value={password} onChange={setPassword} />
      ) : null}
      <Button type="submit" variant="outline" className="w-fit" disabled={pending}>
        {pending ? "Removing…" : "Remove authenticator app"}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Remove the authenticator app?"
        description="Codes from the app stop working. Email and authenticator sign-in turns off, and so does a second step that uses the app."
        confirmLabel="Remove app"
        destructive
        onConfirm={() => void onRemove(password)}
      />
    </form>
  );
}
