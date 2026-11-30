"use client";

import { useState } from "react";
import { useBrand, useSaveBrand } from "@/hooks/use-brand";
import { meetsTextContrast, type TenantBrand } from "@/lib/brand";
import { PasskeyCard } from "@/components/auth/passkey-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

const emptyBrand: TenantBrand = {
  name: "",
  slug: "",
  primary: "#18181b",
  foreground: "#fafafa",
  radius: "0.625rem",
  logoUrl: null,
};

export function SettingsView() {
  const brand = useBrand();

  if (brand.isLoading) {
    return <Skeleton className="h-64 w-full max-w-xl" />;
  }

  return (
    <BrandForm
      key={brand.data?.brand?.slug ?? "new"}
      initial={brand.data?.brand ?? emptyBrand}
      loadError={brand.isError ? brand.error.message : null}
    />
  );
}

function BrandForm({ initial, loadError }: { initial: TenantBrand; loadError: string | null }) {
  const save = useSaveBrand();
  const [primary, setPrimary] = useState(initial.primary);
  const [foreground, setForeground] = useState(initial.foreground);
  const [radius, setRadius] = useState(initial.radius);
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [logoUrl, setLogoUrl] = useState(initial.logoUrl ?? "");
  const contrastOk = meetsTextContrast(foreground, primary);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Branding</h1>
        <p className="text-sm text-muted-foreground">
          Tenant colors replace the primary tokens in light and dark mode.
        </p>
      </div>
      <PasskeyCard />
      {loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Branding could not be loaded</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>Color pair</CardTitle>
          <CardDescription>Text on the primary color must meet WCAG AA contrast.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate({
                name,
                slug,
                primary,
                foreground,
                radius,
                logoUrl: logoUrl || null,
              });
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="brand-name">Name</Label>
              <Input id="brand-name" value={name} onChange={(event) => setName(event.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="brand-slug">Slug</Label>
              <Input id="brand-slug" value={slug} onChange={(event) => setSlug(event.target.value)} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="brand-primary">Primary</Label>
                <Input
                  id="brand-primary"
                  value={primary}
                  onChange={(event) => setPrimary(event.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="brand-foreground">Foreground</Label>
                <Input
                  id="brand-foreground"
                  value={foreground}
                  onChange={(event) => setForeground(event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="brand-radius">Radius</Label>
              <Input id="brand-radius" value={radius} onChange={(event) => setRadius(event.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="brand-logo">Logo URL</Label>
              <Input
                id="brand-logo"
                type="url"
                value={logoUrl}
                onChange={(event) => setLogoUrl(event.target.value)}
                placeholder="https://"
              />
            </div>
            <p className="rounded-lg px-3 py-2 text-sm" style={{ background: primary, color: foreground }}>
              {contrastOk ? "Contrast passes AA." : "Contrast is too low for text."}
            </p>
            {save.isError ? (
              <Alert variant="destructive">
                <AlertTitle>Could not save branding</AlertTitle>
                <AlertDescription>{save.error.message}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" disabled={save.isPending || !contrastOk}>
              {save.isPending ? "Saving" : "Save branding"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
