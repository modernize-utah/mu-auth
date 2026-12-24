"use client";

import { ClientCredentialsDialog } from "@/components/client-credentials-dialog";
import { CopyField } from "@/components/copy-field";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useUpdateAccount, type PortalAccount } from "@/hooks/use-accounts";
import { forgetClientSecret, rememberClientSecret, useClientSecret } from "@/lib/client-secret";

export function AccountCredentialsCard({ account, canEdit }: { account: PortalAccount; canEdit: boolean }) {
  const rotate = useUpdateAccount(account.id);
  const secret = useClientSecret(account.id);

  function rotateSecret() {
    rotate.mutate(
      {
        title: account.title,
        description: account.description,
        imageUrl: account.imageUrl,
        domains: account.domains,
        callbacks: account.callbacks,
        allowlist: account.allowlist,
        rotateSecret: true,
      },
      {
        onSuccess: (result) => {
          if (result.account.clientSecret) {
            rememberClientSecret(account.id, result.account.clientSecret);
          }
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Credentials</CardTitle>
        <CardDescription>
          The client id identifies this application. Creating the account or rotating the secret opens the client secret
          once.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <CopyField id="client-id" label="Client ID" value={account.clientId} />
        <ClientCredentialsDialog
          key={secret ?? "closed"}
          open={secret !== null}
          clientId={account.clientId}
          clientSecret={secret ?? ""}
          projectId={account.slug}
          redirectUris={account.callbacks}
          domains={account.domains}
          onClose={() => forgetClientSecret(account.id)}
        />
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-medium">Client secret</h3>
            <p className="text-sm text-muted-foreground">
              {account.hasClientSecret
                ? "A client secret is stored as a hash. It is shown in a dialog when it is issued, and closing that dialog removes the only readable copy."
                : "This application has no client secret. Issue one to use it as a confidential client."}
            </p>
          </div>
          {canEdit && account.hasClientSecret ? (
            <ConfirmDialog
              title="Rotate the client secret?"
              description="The current secret stops working right away. Update every server that uses it with the new secret."
              confirmLabel="Rotate secret"
              destructive
              onConfirm={rotateSecret}
              trigger={
                <Button type="button" variant="outline" className="w-fit" disabled={rotate.isPending}>
                  {rotate.isPending ? "Rotating…" : "Rotate client secret"}
                </Button>
              }
            />
          ) : canEdit ? (
            <Button type="button" variant="outline" className="w-fit" disabled={rotate.isPending} onClick={rotateSecret}>
              {rotate.isPending ? "Issuing…" : "Issue client secret"}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Only an owner or admin can issue a new client secret.</p>
          )}
        </div>
        {rotate.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {rotate.error.message}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
