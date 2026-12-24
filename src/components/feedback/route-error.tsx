"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Shared body for `error.tsx` boundaries. Server error messages are generic in production, so show the digest. */
export function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">This page could not load. Try again, or come back in a few minutes.</p>
        {digest ? <p className="font-mono text-xs text-muted-foreground">Reference: {digest}</p> : null}
      </div>
      <Button type="button" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
