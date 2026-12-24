"use client";

import { DownloadIcon } from "lucide-react";
import { useState } from "react";
import { CopyField } from "@/components/copy-field";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { downloadClientSettings, googleWebClientSettings } from "@/lib/client-settings";

export function ClientCredentialsDialog({
  open,
  clientId,
  clientSecret,
  projectId,
  redirectUris,
  domains,
  onClose,
}: {
  open: boolean;
  clientId: string;
  clientSecret: string;
  projectId: string;
  redirectUris: string[];
  domains: string[];
  onClose: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);

  function requestClose() {
    if (saved) {
      onClose();
    } else {
      setConfirming(true);
    }
  }

  function download() {
    const settings = googleWebClientSettings({
      clientId,
      clientSecret,
      projectId,
      issuer: window.location.origin,
      redirectUris,
      domains,
    });
    downloadClientSettings(settings, clientId);
    setSaved(true);
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            requestClose();
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Client credentials</DialogTitle>
            <DialogDescription>
              Closing this dialog hides the client secret. The portal stores only a hash, so you will not see this secret
              again.
            </DialogDescription>
          </DialogHeader>
          <CopyField id="issued-client-id" label="Client ID" value={clientId} />
          <CopyField id="issued-client-secret" label="Client secret" value={clientSecret} onCopied={() => setSaved(true)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={requestClose}>
              Close
            </Button>
            <Button type="button" onClick={download}>
              <DownloadIcon />
              Download JSON
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Close without saving the secret?"
        description="You have not copied or downloaded the client secret. After you close, it cannot be shown again and you will need to rotate it."
        confirmLabel="Close anyway"
        cancelLabel="Keep it open"
        destructive
        onConfirm={() => {
          setConfirming(false);
          onClose();
        }}
      />
    </>
  );
}
