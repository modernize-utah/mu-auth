"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ListTabs, type ListTabItem } from "@/components/layout/list-tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccounts, useCreateAccount } from "@/hooks/use-accounts";
import { ACCOUNT_IMAGE_ACCEPT, ACCOUNT_IMAGE_ERROR, ACCOUNT_IMAGE_MAX_BYTES, isHttpsImageUrl } from "@/lib/account-image";
import type { AccountsSection } from "@/lib/app-sections";
import { rememberClientSecret } from "@/lib/client-secret";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function fileError(file: File): string | null {
  if (!IMAGE_TYPES.has(file.type) || file.size === 0 || file.size > ACCOUNT_IMAGE_MAX_BYTES) {
    return ACCOUNT_IMAGE_ERROR;
  }
  return null;
}

const accountTabs: ListTabItem[] = [
  { id: "accounts", label: "Your accounts", href: "/app", icon: "layout-grid" },
  { id: "create", label: "Create an account", href: "/app/new", icon: "plus" },
];

export function AccountsView({ section }: { section: AccountsSection }) {
  const accounts = useAccounts();
  const create = useCreateAccount();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [imageSource, setImageSource] = useState<"url" | "upload">("url");
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);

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
      return;
    }
    setImageUrl("");
  }

  return (
    <ListTabs
      label="Accounts"
      title="Accounts"
      description="Each account is an application that signs people in through this portal. You see the applications created for this sign-in. Signing in to an application does not add it here."
      tabs={accountTabs}
      activeId={section}
    >
      {section === "accounts" ? (
        <>
          {accounts.isPending ? <p>Loading accounts</p> : null}
          {accounts.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {accounts.error.message}
            </p>
          ) : null}
          {accounts.data?.accounts.length === 0 ? <p>No accounts yet. Create one for an application.</p> : null}
          <div className="grid gap-4">
            {accounts.data?.accounts.map((account) => (
              <Card key={account.id}>
                <CardHeader>
                  <CardTitle>{account.title}</CardTitle>
                  <CardDescription>
                    {account.description || "No description yet."} Role: {account.role}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild>
                    <Link href={`/app/accounts/${account.id}/application`}>Configure</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      ) : null}
      {section === "create" ? (
      <Card>
        <CardHeader>
          <CardTitle>Create an account</CardTitle>
          <CardDescription>You become the owner. The client secret opens in a dialog on the account page.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3"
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
              create.mutate(
                {
                  title,
                  slug,
                  description,
                  imageUrl: imageSource === "url" ? imageUrl : "",
                  image: imageSource === "upload" ? imageFile : null,
                },
                {
                  onSuccess: (result) => {
                    const issued = result.account.clientSecret;
                    if (issued) {
                      rememberClientSecret(result.account.id, issued);
                    }
                    setTitle("");
                    setSlug("");
                    setDescription("");
                    setImageUrl("");
                    setImageFile(null);
                    setImageError(null);
                    replacePreview(null);
                    router.push(`/app/accounts/${result.account.id}/credentials`);
                  },
                },
              );
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-title">App title</Label>
              <Input id="account-title" required value={title} onChange={(event) => setTitle(event.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-slug">Slug</Label>
              <Input id="account-slug" required value={slug} onChange={(event) => setSlug(event.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-description">Description</Label>
              <Input id="account-description" value={description} onChange={(event) => setDescription(event.target.value)} />
            </div>
            <fieldset className="flex flex-col gap-3" disabled={create.isPending}>
              <legend className="text-sm font-medium">App image</legend>
              <p className="text-sm text-muted-foreground">Optional. People see this image when they sign in.</p>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="account-image-source"
                    checked={imageSource === "url"}
                    onChange={() => chooseImageSource("url")}
                  />
                  From a URL
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="account-image-source"
                    checked={imageSource === "upload"}
                    onChange={() => chooseImageSource("upload")}
                  />
                  Upload a file
                </label>
              </div>
              {imageSource === "url" ? (
                <div key="image-url" className="flex flex-col gap-1.5">
                  <Label htmlFor="account-image-url">Image URL</Label>
                  <Input
                    id="account-image-url"
                    type="url"
                    inputMode="url"
                    placeholder="https://example.org/logo.png"
                    value={imageUrl}
                    aria-invalid={imageError ? true : undefined}
                    onChange={(event) => {
                      setImageUrl(event.target.value);
                      setImageError(null);
                    }}
                  />
                </div>
              ) : (
                <div key="image-file" className="flex flex-col gap-1.5">
                  <Label htmlFor="account-image-file">Image file</Label>
                  <Input
                    id="account-image-file"
                    type="file"
                    accept={ACCOUNT_IMAGE_ACCEPT}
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
                </div>
              )}
              {imageSource === "url" && isHttpsImageUrl(imageUrl) ? (
                <img src={imageUrl.trim()} alt="" className="h-12 w-12 rounded-md object-cover" />
              ) : null}
              {imageSource === "upload" && previewUrl ? (
                <img src={previewUrl} alt="" className="h-12 w-12 rounded-md object-cover" />
              ) : null}
              {imageError ? (
                <p role="alert" className="text-sm text-destructive">
                  {imageError}
                </p>
              ) : null}
            </fieldset>
            {create.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {create.error.message}
              </p>
            ) : null}
            <Button type="submit" disabled={create.isPending}>
              Create account
            </Button>
          </form>
        </CardContent>
      </Card>
      ) : null}
    </ListTabs>
  );
}
