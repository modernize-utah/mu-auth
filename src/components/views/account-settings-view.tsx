"use client";

import { useEffect, useState } from "react";
import { AUTHENTICATORS, AUTHENTICATOR_LABELS, type Authenticator } from "@/lib/providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAccount, useUpdateAccount } from "@/hooks/use-accounts";

function lines(value: string) {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function AccountSettingsView({ accountId }: { accountId: string }) {
  const account = useAccount(accountId);
  const update = useUpdateAccount(accountId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [providers, setProviders] = useState<Authenticator[]>([]);
  const [domains, setDomains] = useState("");
  const [callbacks, setCallbacks] = useState("");
  const [allowlist, setAllowlist] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const current = account.data?.account;
  const canEdit = current?.role === "owner" || current?.role === "admin";

  useEffect(() => {
    if (!current) {
      return;
    }
    setTitle(current.title);
    setDescription(current.description);
    setImageUrl(current.imageUrl ?? "");
    setProviders(current.providers);
    setDomains(current.domains.join("\n"));
    setCallbacks(current.callbacks.join("\n"));
    setAllowlist(current.allowlist.join("\n"));
  }, [current]);

  if (account.isPending) {
    return <p>Loading account</p>;
  }
  if (account.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {account.error.message}
      </p>
    );
  }
  if (!current) {
    return <p>Account not found.</p>;
  }

  function payload(rotateSecret = false) {
    return {
      title,
      description,
      imageUrl: imageUrl || null,
      providers,
      domains: lines(domains),
      callbacks: lines(callbacks),
      allowlist: lines(allowlist),
      rotateSecret,
    };
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{current.title}</h1>
        <p className="text-sm text-muted-foreground">
          People see this title, description, and image when they sign in. Client id{" "}
          <span className="font-mono">{current.clientId}</span>
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Application</CardTitle>
          <CardDescription>
            Choose the sign-in methods, approved domains, callback URLs, and an optional email allowlist.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setSecret(null);
              update.mutate(payload(false), {
                onSuccess: (result) => setSecret(result.account.clientSecret ?? null),
              });
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-title">App title</Label>
              <Input id="config-title" required disabled={!canEdit} value={title} onChange={(event) => setTitle(event.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-description">Description</Label>
              <Textarea id="config-description" disabled={!canEdit} value={description} onChange={(event) => setDescription(event.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-image">Image URL</Label>
              <Input id="config-image" type="url" disabled={!canEdit} value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} />
            </div>
            <fieldset className="flex flex-col gap-2" disabled={!canEdit}>
              <legend className="text-sm font-medium">Sign-in methods</legend>
              {AUTHENTICATORS.map((authenticator) => (
                <label key={authenticator} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={providers.includes(authenticator)}
                    onChange={(event) => {
                      setProviders((currentProviders) =>
                        event.target.checked
                          ? [...currentProviders, authenticator]
                          : currentProviders.filter((item) => item !== authenticator),
                      );
                    }}
                  />
                  {AUTHENTICATOR_LABELS[authenticator]}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-domains">Approved domains</Label>
              <Textarea id="config-domains" disabled={!canEdit} value={domains} onChange={(event) => setDomains(event.target.value)} placeholder="example.org" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-callbacks">Callback URLs</Label>
              <Textarea id="config-callbacks" disabled={!canEdit} value={callbacks} onChange={(event) => setCallbacks(event.target.value)} placeholder="https://app.example.org/callback" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-allowlist">Email allowlist</Label>
              <Textarea id="config-allowlist" disabled={!canEdit} value={allowlist} onChange={(event) => setAllowlist(event.target.value)} placeholder="Leave empty to allow any email" />
            </div>
            {update.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {update.error.message}
              </p>
            ) : null}
            {secret ? (
              <p role="status" className="text-sm">
                New client secret: <span className="font-mono">{secret}</span>
              </p>
            ) : null}
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={update.isPending}>
                  Save
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={update.isPending}
                  onClick={() => {
                    setSecret(null);
                    update.mutate(payload(true), {
                      onSuccess: (result) => setSecret(result.account.clientSecret ?? null),
                    });
                  }}
                >
                  Rotate client secret
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Only an owner or admin can change this account.</p>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
