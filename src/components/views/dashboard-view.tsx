"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function DashboardView() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-sm text-muted-foreground">
          This area loads in the browser. Data comes from the backend-for-frontend after sign-in.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
            <CardDescription>A tenant-scoped example that travels through every layer.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/app/notes">Open notes</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Branding</CardTitle>
            <CardDescription>Set the tenant color pair. Contrast is checked before it is saved.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild>
              <Link href="/app/settings">Edit branding</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
