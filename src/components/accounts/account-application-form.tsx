"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AccountImageField } from "@/components/accounts/account-image-field";
import { ACCOUNT_DESCRIPTION_MAX, ACCOUNT_TITLE_MAX } from "@/components/accounts/account-limits";
import { FormField } from "@/components/layout/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateAccount, type PortalAccount } from "@/hooks/use-accounts";
import { useImagePicker } from "@/hooks/use-image-picker";
import { accountImageSrc, privateBlobPathname, publicBlobPathname } from "@/lib/account-image";

function lines(value: string) {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function isStoredBlob(imageUrl: string | null, accountId: string) {
  return Boolean(imageUrl && (publicBlobPathname(imageUrl, accountId) || privateBlobPathname(imageUrl, accountId)));
}

/** Initializes from `account` once; remount with a new key to load fresh server data. */
export function AccountApplicationForm({ account, canEdit }: { account: PortalAccount; canEdit: boolean }) {
  const save = useUpdateAccount(account.id);
  const [title, setTitle] = useState(account.title);
  const [description, setDescription] = useState(account.description);
  const [domains, setDomains] = useState(account.domains.join("\n"));
  const [callbacks, setCallbacks] = useState(account.callbacks.join("\n"));
  const [allowlist, setAllowlist] = useState(account.allowlist.join("\n"));
  const picker = useImagePicker({
    url: account.imageUrl ?? "",
    source: isStoredBlob(account.imageUrl, account.id) ? "upload" : "url",
  });
  const storedSrc = accountImageSrc(picker.url, account.id);
  const previewSrc = picker.source === "upload" ? picker.previewUrl || storedSrc : storedSrc;
  const replacingImage = picker.source === "upload" && picker.file !== null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Application</CardTitle>
        <CardDescription>Choose the approved domains, callback URLs, and an optional email allowlist.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!picker.validate()) {
              return;
            }
            save.mutate({
              title,
              description,
              imageUrl: replacingImage ? null : picker.url || null,
              image: replacingImage ? picker.file : null,
              domains: lines(domains),
              callbacks: lines(callbacks),
              allowlist: lines(allowlist),
            }, {
              onSuccess: () => toast.success("Changes saved"),
            });
          }}
        >
          <fieldset className="flex flex-col gap-6" disabled={!canEdit || save.isPending}>
            <FormField id="config-title" label="App title">
              {(control) => (
                <Input {...control} required maxLength={ACCOUNT_TITLE_MAX} value={title} onChange={(event) => setTitle(event.target.value)} />
              )}
            </FormField>
            <FormField id="config-description" label="Description" hint={`Up to ${ACCOUNT_DESCRIPTION_MAX} characters.`}>
              {(control) => (
                <Textarea
                  {...control}
                  maxLength={ACCOUNT_DESCRIPTION_MAX}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              )}
            </FormField>
            <AccountImageField idPrefix="config" picker={picker} previewSrc={previewSrc} />
            <FormField id="config-domains" label="Approved domains" hint="One per line.">
              {(control) => (
                <Textarea {...control} value={domains} onChange={(event) => setDomains(event.target.value)} placeholder="example.org" />
              )}
            </FormField>
            <FormField id="config-callbacks" label="Callback URLs" hint="One per line.">
              {(control) => (
                <Textarea
                  {...control}
                  value={callbacks}
                  onChange={(event) => setCallbacks(event.target.value)}
                  placeholder="https://app.example.org/callback"
                />
              )}
            </FormField>
            <FormField id="config-allowlist" label="Email allowlist" hint="One per line. Leave empty to allow any email.">
              {(control) => (
                <Textarea {...control} value={allowlist} onChange={(event) => setAllowlist(event.target.value)} placeholder="person@example.org" />
              )}
            </FormField>
          </fieldset>
          {save.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          ) : null}
          {canEdit ? (
            <Button type="submit" className="w-fit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save changes"}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Only an owner or admin can change this account.</p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
