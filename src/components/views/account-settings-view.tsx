"use client";

import { useEffect, useRef, useState } from "react";
import { ClientCredentialsDialog } from "@/components/client-credentials-dialog";
import { CopyField } from "@/components/copy-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAccount, useUpdateAccount } from "@/hooks/use-accounts";
import { forgetClientSecret, readClientSecret, rememberClientSecret } from "@/lib/client-secret";
import {
  ACCOUNT_IMAGE_ACCEPT,
  ACCOUNT_IMAGE_ERROR,
  ACCOUNT_IMAGE_MAX_BYTES,
  accountImageSrc,
  isHttpsImageUrl,
  privateBlobPathname,
  publicBlobPathname,
} from "@/lib/account-image";
import { AUTHENTICATORS, AUTHENTICATOR_LABELS, type Authenticator } from "@/lib/providers";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function lines(value: string) {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function fileError(file: File): string | null {
  if (!IMAGE_TYPES.has(file.type) || file.size === 0 || file.size > ACCOUNT_IMAGE_MAX_BYTES) {
    return ACCOUNT_IMAGE_ERROR;
  }
  return null;
}

function storedBlob(imageUrl: string, accountId: string) {
  return Boolean(publicBlobPathname(imageUrl, accountId) || privateBlobPathname(imageUrl, accountId));
}

export function AccountSettingsView({ accountId }: { accountId: string }) {
  const account = useAccount(accountId);
  const save = useUpdateAccount(accountId);
  const rotate = useUpdateAccount(accountId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageSource, setImageSource] = useState<"url" | "upload">("url");
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);
  const [providers, setProviders] = useState<Authenticator[]>([]);
  const [domains, setDomains] = useState("");
  const [callbacks, setCallbacks] = useState("");
  const [allowlist, setAllowlist] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const current = account.data?.account;
  const canEdit = current?.role === "owner" || current?.role === "admin";
  const imageSrc = accountImageSrc(imageUrl, accountId);

  useEffect(() => {
    return () => {
      if (previewRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(previewRef.current);
      }
    };
  }, []);

  function replacePreview(next: string | null) {
    if (previewRef.current?.startsWith("blob:")) {
      URL.revokeObjectURL(previewRef.current);
    }
    previewRef.current = next;
    setPreviewUrl(next);
  }

  function chooseImageSource(next: "url" | "upload") {
    setImageSource(next);
    setImageError(null);
    if (next === "url") {
      setImageFile(null);
      replacePreview(null);
    }
  }

  useEffect(() => {
    setSecret(readClientSecret(accountId));
  }, [accountId]);

  useEffect(() => {
    if (!current) {
      return;
    }
    setTitle(current.title);
    setDescription(current.description);
    setImageUrl(current.imageUrl ?? "");
    setImageSource(current.imageUrl && storedBlob(current.imageUrl, accountId) ? "upload" : "url");
    setImageFile(null);
    setImageError(null);
    if (previewRef.current?.startsWith("blob:")) {
      URL.revokeObjectURL(previewRef.current);
    }
    previewRef.current = null;
    setPreviewUrl(null);
    setProviders(current.providers);
    setDomains(current.domains.join("\n"));
    setCallbacks(current.callbacks.join("\n"));
    setAllowlist(current.allowlist.join("\n"));
  }, [accountId, current]);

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

  function hideSecret() {
    forgetClientSecret(accountId);
    setSecret(null);
  }

  function rotateSecret() {
    if (!current) {
      return;
    }
    rotate.mutate(
      {
        title: current.title,
        description: current.description,
        imageUrl: current.imageUrl,
        providers: current.providers,
        domains: current.domains,
        callbacks: current.callbacks,
        allowlist: current.allowlist,
        rotateSecret: true,
      },
      {
        onSuccess: (result) => {
          const issued = result.account.clientSecret ?? null;
          setSecret(issued);
          if (issued) {
            rememberClientSecret(accountId, issued);
          }
        },
      },
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{current.title}</h1>
        <p className="text-sm text-muted-foreground">
          People see this title, description, and image when they sign in.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Credentials</CardTitle>
          <CardDescription>
            The client id identifies this application. Creating the account or rotating the secret opens the client
            secret once.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <CopyField id="client-id" label="Client ID" value={current.clientId} />
          <ClientCredentialsDialog
            open={secret !== null}
            clientId={current.clientId}
            clientSecret={secret ?? ""}
            projectId={current.slug}
            redirectUris={current.callbacks}
            domains={current.domains}
            onClose={hideSecret}
          />
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">Client secret</p>
              <p className="text-sm text-muted-foreground">
                {current.hasClientSecret
                  ? "A client secret is stored as a hash. It is shown in a dialog when it is issued, and closing that dialog removes the only readable copy."
                  : "This application has no client secret. Issue one to use it as a confidential client."}
              </p>
            </div>
            {canEdit ? (
              <Button type="button" variant="outline" className="w-fit" disabled={rotate.isPending} onClick={rotateSecret}>
                {current.hasClientSecret ? "Rotate client secret" : "Issue client secret"}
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
              if (imageSource === "url" && imageUrl.trim() && !isHttpsImageUrl(imageUrl)) {
                setImageError("Image URL must be an https URL");
                return;
              }
              if (imageSource === "upload" && imageFile) {
                const problem = fileError(imageFile);
                if (problem) {
                  setImageError(problem);
                  return;
                }
              }
              setImageError(null);
              const replacingImage = imageSource === "upload" && imageFile;
              save.mutate({
                title,
                description,
                imageUrl: replacingImage ? null : imageUrl || null,
                image: replacingImage ? imageFile : null,
                providers,
                domains: lines(domains),
                callbacks: lines(callbacks),
                allowlist: lines(allowlist),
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
            <fieldset className="flex flex-col gap-3" disabled={!canEdit || save.isPending}>
              <legend className="text-sm font-medium">App image</legend>
              <p className="text-sm text-muted-foreground">Optional. People see this image when they sign in.</p>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="config-image-source"
                    checked={imageSource === "url"}
                    onChange={() => chooseImageSource("url")}
                  />
                  From a URL
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="config-image-source"
                    checked={imageSource === "upload"}
                    onChange={() => chooseImageSource("upload")}
                  />
                  Upload a file
                </label>
              </div>
              {imageSource === "url" ? (
                <div key="config-image-url" className="flex flex-col gap-1.5">
                  <Label htmlFor="config-image">Image URL</Label>
                  <Input
                    id="config-image"
                    type="url"
                    inputMode="url"
                    placeholder="https://example.org/logo.png"
                    disabled={!canEdit}
                    value={imageUrl}
                    aria-invalid={imageError ? true : undefined}
                    onChange={(event) => {
                      setImageUrl(event.target.value);
                      setImageError(null);
                    }}
                  />
                </div>
              ) : (
                <div key="config-image-file" className="flex flex-col gap-1.5">
                  <Label htmlFor="config-image-file">Image file</Label>
                  <Input
                    id="config-image-file"
                    type="file"
                    accept={ACCOUNT_IMAGE_ACCEPT}
                    disabled={!canEdit}
                    aria-invalid={imageError ? true : undefined}
                    onChange={(event) => {
                      const next = event.target.files?.[0] ?? null;
                      setImageError(null);
                      if (!next) {
                        setImageFile(null);
                        replacePreview(null);
                        return;
                      }
                      const problem = fileError(next);
                      if (problem) {
                        setImageFile(null);
                        replacePreview(null);
                        setImageError(problem);
                        event.target.value = "";
                        return;
                      }
                      setImageFile(next);
                      replacePreview(URL.createObjectURL(next));
                    }}
                  />
                  <p className="text-sm text-muted-foreground">PNG, JPEG, WebP, or GIF under 2 MB. The file is stored in the public Blob store.</p>
                </div>
              )}
              {imageSource === "url" && imageSrc ? <img src={imageSrc} alt="" className="h-12 w-12 rounded-md object-cover" /> : null}
              {imageSource === "upload" && (previewUrl || imageSrc) ? (
                <img src={previewUrl || imageSrc || ""} alt="" className="h-12 w-12 rounded-md object-cover" />
              ) : null}
              {imageError ? (
                <p role="alert" className="text-sm text-destructive">
                  {imageError}
                </p>
              ) : null}
            </fieldset>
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
            {save.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {save.error.message}
              </p>
            ) : null}
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={save.isPending}>
                  Save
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
