"use client";

import { toast } from "sonner";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAsyncAction } from "@/hooks/use-async-action";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-flow";
import type { ProfilePasskey } from "@/lib/bff-types";
import { passkeyLabel, passkeyProviderName } from "@/lib/passkey-label";

export function ProfileCredentials({
  passkeys,
  onChanged,
}: {
  passkeys: ProfilePasskey[];
  onChanged: () => Promise<void>;
}) {
  const { pending, error, run } = useAsyncAction("Could not update your passkeys.");

  const addPasskey = (attachment: "platform" | "cross-platform", name: string) =>
    run(async () => {
      unwrap(await authClient.passkey.addPasskey({ name, authenticatorAttachment: attachment }), "Could not add the passkey.");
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
              return (
                <li key={passkey.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                  <span className="flex flex-col">
                    <span className="font-medium">{label}</span>
                    {provider && provider !== label ? <span className="text-muted-foreground">{provider}</span> : null}
                  </span>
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
                </li>
              );
            })}
          </ul>
        )}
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
  );
}
