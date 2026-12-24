"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountImageField } from "@/components/accounts/account-image-field";
import { ACCOUNT_DESCRIPTION_MAX, ACCOUNT_SLUG_MAX, ACCOUNT_TITLE_MAX } from "@/components/accounts/account-limits";
import { FormField } from "@/components/layout/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCreateAccount } from "@/hooks/use-accounts";
import { useImagePicker } from "@/hooks/use-image-picker";
import { isHttpsImageUrl } from "@/lib/account-image";
import { rememberClientSecret } from "@/lib/client-secret";

export function CreateAccountForm() {
  const create = useCreateAccount();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const picker = useImagePicker();
  const previewSrc =
    picker.source === "upload" ? picker.previewUrl : isHttpsImageUrl(picker.url) ? picker.url.trim() : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create an account</CardTitle>
        <CardDescription>You become the owner. The client secret opens in a dialog on the account page.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!picker.validate()) {
              return;
            }
            create.mutate(
              {
                title,
                slug,
                description,
                imageUrl: picker.source === "url" ? picker.url : "",
                image: picker.source === "upload" ? picker.file : null,
              },
              {
                onSuccess: (result) => {
                  if (result.account.clientSecret) {
                    rememberClientSecret(result.account.id, result.account.clientSecret);
                  }
                  router.push(`/app/accounts/${result.account.id}/credentials`);
                },
              },
            );
          }}
        >
          <fieldset className="flex flex-col gap-6" disabled={create.isPending}>
            <FormField id="account-title" label="App title">
              {(control) => (
                <Input {...control} required maxLength={ACCOUNT_TITLE_MAX} value={title} onChange={(event) => setTitle(event.target.value)} />
              )}
            </FormField>
            <FormField id="account-slug" label="Slug" hint="Lowercase letters, numbers, and hyphens. Used as the project id.">
              {(control) => (
                <Input
                  {...control}
                  required
                  maxLength={ACCOUNT_SLUG_MAX}
                  autoCapitalize="none"
                  spellCheck={false}
                  value={slug}
                  onChange={(event) => setSlug(event.target.value)}
                />
              )}
            </FormField>
            <FormField id="account-description" label="Description" hint={`Optional. Up to ${ACCOUNT_DESCRIPTION_MAX} characters.`}>
              {(control) => (
                <Textarea
                  {...control}
                  maxLength={ACCOUNT_DESCRIPTION_MAX}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              )}
            </FormField>
            <AccountImageField idPrefix="account" picker={picker} previewSrc={previewSrc} />
          </fieldset>
          {create.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {create.error.message}
            </p>
          ) : null}
          <Button type="submit" className="w-fit" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create account"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
