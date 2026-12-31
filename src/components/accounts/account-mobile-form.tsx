"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CopyField } from "@/components/copy-field";
import { ErrorState, LoadingState } from "@/components/feedback/states";
import { FormField } from "@/components/layout/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useMobileSettings, useUpdateMobileSettings } from "@/hooks/use-mobile-settings";
import type { MobileSettings } from "@/lib/bff-types";

export function AccountMobileForm({ accountId, canEdit }: { accountId: string; canEdit: boolean }) {
  const settings = useMobileSettings(accountId);
  if (settings.isPending) {
    return <LoadingState label="Loading mobile settings" />;
  }
  if (settings.isError) {
    return <ErrorState message={settings.error.message} onRetry={() => void settings.refetch()} />;
  }
  return <MobileForm key={accountId} accountId={accountId} canEdit={canEdit} settings={settings.data} />;
}

function Toggle({
  id,
  label,
  detail,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  detail: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function MobileForm({ accountId, canEdit, settings }: { accountId: string; canEdit: boolean; settings: MobileSettings }) {
  const save = useUpdateMobileSettings(accountId);
  const [enabled, setEnabled] = useState(Boolean(settings.mobileClientId));
  const [callbacks, setCallbacks] = useState(settings.callbacks.join("\n"));
  const [accountScope, setAccountScope] = useState(settings.accountScope);
  const [iosLoginMode, setIosLoginMode] = useState(settings.iosLoginMode);
  const [hideSocialLogin, setHideSocialLogin] = useState(settings.hideSocialLogin);
  const [webhookUrl, setWebhookUrl] = useState(settings.webhookUrl ?? "");
  const [webhookSecret, setWebhookSecret] = useState<string | null>(null);
  const locked = !canEdit || save.isPending;

  function submit(rotateWebhookSecret = false) {
    save.mutate(
      {
        enabled,
        callbacks: callbacks
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
        accountScope,
        iosLoginMode,
        hideSocialLogin,
        webhookUrl: webhookUrl.trim() || null,
        rotateWebhookSecret,
      },
      {
        onSuccess: (saved) => {
          if (saved.webhookSecret || !saved.webhookUrl) {
            setWebhookSecret(saved.webhookSecret ?? null);
          }
          toast.success("Changes saved");
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mobile</CardTitle>
        <CardDescription>Let an iOS or Android app sign people in with the same account id as your website.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {settings.mobileClientId ? <CopyField id="mobile-client-id" label="Mobile client ID" value={settings.mobileClientId} /> : null}
        {webhookSecret ? (
          <div className="flex flex-col gap-2">
            <CopyField id="webhook-secret" label="Webhook signing secret" value={webhookSecret} />
            <p className="text-sm text-muted-foreground">Copy this secret now. You will not see it again.</p>
          </div>
        ) : null}
        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <fieldset className="flex flex-col gap-6" disabled={locked}>
            <Toggle
              id="mobile-enabled"
              label="Direct mobile sign-in"
              detail="Creates a public client with no secret. Turning it off signs out every mobile session."
              checked={enabled}
              disabled={locked}
              onChange={setEnabled}
            />
            <FormField
              id="mobile-callbacks"
              label="Mobile callback URLs"
              hint="One per line. Use an https Universal Link on an approved domain or a reverse-domain scheme."
            >
              {(control) => (
                <Textarea
                  {...control}
                  value={callbacks}
                  onChange={(event) => setCallbacks(event.target.value)}
                  placeholder="org.example.app:/callback"
                />
              )}
            </FormField>
            <Toggle
              id="mobile-account-scope"
              label="Allow account management"
              detail="Lets the mobile app request the account scope to manage passwords, pincodes, usernames, and child accounts."
              checked={accountScope}
              disabled={locked}
              onChange={setAccountScope}
            />
            <Toggle
              id="mobile-ios"
              label="iOS login rules for every sign-in"
              detail="Shows Sign in with Apple first and hides other providers when Apple is unavailable. Always on for the mobile client. Your backend can also send platform=ios."
              checked={iosLoginMode}
              disabled={locked}
              onChange={setIosLoginMode}
            />
            <Toggle
              id="mobile-hide-social"
              label="Hide all social login"
              detail="Removes Apple and every other provider, for example for apps in the Kids Category."
              checked={hideSocialLogin}
              disabled={locked}
              onChange={setHideSocialLogin}
            />
            <FormField
              id="mobile-webhook"
              label="Deletion webhook URL"
              hint="An https URL on an approved domain. We notify it when someone deletes their account or disconnects from your app."
            >
              {(control) => (
                <Input
                  {...control}
                  type="url"
                  value={webhookUrl}
                  onChange={(event) => setWebhookUrl(event.target.value)}
                  placeholder="https://api.example.org/webhooks/mu-auth"
                />
              )}
            </FormField>
          </fieldset>
          {save.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          ) : null}
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save changes"}
              </Button>
              {settings.webhookUrl ? (
                <Button type="button" variant="outline" disabled={save.isPending} onClick={() => submit(true)}>
                  Rotate webhook secret
                </Button>
              ) : null}
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
