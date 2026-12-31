"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { FormField } from "@/components/layout/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAsyncAction } from "@/hooks/use-async-action";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-flow";
import type { ProfilePasskey } from "@/lib/bff-types";
import { passkeyLabel, passkeyProviderName } from "@/lib/passkey-label";

export function ProfileCredentials({
  passkeys,
  onChanged,
  blocked,
}: {
  passkeys: ProfilePasskey[];
  onChanged: () => Promise<void>;
  /** Shown in place of the add buttons when adding is not allowed right now. */
  blocked?: ReactNode;
}) {
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const { pending, error, run } = useAsyncAction("Could not update your passkeys.");

  const renamePasskey = (id: string, name: string) =>
    run(async () => {
      unwrap(await authClient.passkey.updatePasskey({ id, name: name.trim() }), "Could not rename the passkey.");
      setEditing(null);
      await onChanged();
    });

  const addPasskey = (attachment: "platform" | "cross-platform") =>
    run(async () => {
      unwrap(await authClient.passkey.addPasskey({ authenticatorAttachment: attachment }), "Could not add the passkey.");
      toast.success("Passkey added");
      await onChanged();
    });

  const removePasskey = (id: string, label: string) =>
    run(async () => {
      unwrap(await authClient.passkey.deletePasskey({ id }), "Could not remove the passkey.");
      toast.success(`Removed ${label}`);
      await onChanged();
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Passkeys</CardTitle>
        <CardDescription>This device uses a biometric check or PIN. A security key is a separate device.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {passkeys.length === 0 ? (
          <p className="text-sm text-muted-foreground">No passkeys yet.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border">
            {passkeys.map((passkey) => {
              const label = passkeyLabel(passkey);
              const provider = passkeyProviderName(passkey);
              if (editing?.id === passkey.id) {
                return (
                  <li key={passkey.id} className="p-3">
                    <form
                      className="flex flex-col gap-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void renamePasskey(editing.id, editing.name);
                      }}
                    >
                      <FormField id={`passkey-${passkey.id}`} label="Passkey name">
                        {(control) => (
                          <Input {...control} required maxLength={60} value={editing.name} onChange={(event) => setEditing({ id: passkey.id, name: event.target.value })} />
                        )}
                      </FormField>
                      <div className="flex gap-2">
                        <Button type="submit" disabled={pending || !editing.name.trim()}>
                          Save name
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                          Cancel
                        </Button>
                      </div>
                    </form>
                  </li>
                );
              }
              return (
                <li key={passkey.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                  <span className="flex flex-col">
                    <span className="font-medium">{label}</span>
                    {provider && provider !== label ? <span className="text-muted-foreground">{provider}</span> : null}
                  </span>
                  <div className="flex gap-2">
                  <Button type="button" variant="ghost" disabled={pending} aria-label={`Rename ${label}`} onClick={() => setEditing({ id: passkey.id, name: label })}>
                    Rename
                  </Button>
                  <ConfirmDialog
                    title={`Remove ${label}?`}
                    description="You will no longer be able to sign in with this passkey."
                    confirmLabel="Remove passkey"
                    destructive
                    onConfirm={() => void removePasskey(passkey.id, label)}
                    trigger={
                      <Button type="button" variant="outline" disabled={pending} aria-label={`Remove ${label}`}>
                        Remove
                      </Button>
                    }
                  />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {blocked ?? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={pending} onClick={() => void addPasskey("platform")}>
            Add this device
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => void addPasskey("cross-platform")}>
            Add a security key
          </Button>
        </div>
        )}
      </CardContent>
    </Card>
  );
}
