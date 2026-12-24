"use client";

import { RouteError } from "@/components/feedback/route-error";
import { ScrollPanel } from "@/components/layout/scroll-panel";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ScrollPanel>
      <RouteError error={error} retry={retry} />
    </ScrollPanel>
  );
}
