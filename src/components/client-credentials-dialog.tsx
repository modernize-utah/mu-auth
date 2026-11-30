"use client";

import { DownloadIcon } from "lucide-react";
import { CopyField } from "@/components/copy-field";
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
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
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
        <CopyField id="issued-client-secret" label="Client secret" value={clientSecret} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button type="button" onClick={download}>
            <DownloadIcon />
            Download JSON
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
