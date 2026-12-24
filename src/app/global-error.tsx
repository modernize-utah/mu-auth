"use client";

import { RouteError } from "@/components/feedback/route-error";
import { APP_NAME } from "@/lib/brand";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="flex min-h-full items-center justify-center bg-background p-6 font-sans text-foreground">
        <title>{`Something went wrong · ${APP_NAME}`}</title>
        <main id="main" className="w-full max-w-md">
          <RouteError error={error} retry={retry} />
        </main>
      </body>
    </html>
  );
}
