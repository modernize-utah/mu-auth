"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { KEEP_PENDING, useAsyncAction } from "@/hooks/use-async-action";

export const NAVIGATING = KEEP_PENDING;

/**
 * An async action for auth screens. `navigate` pushes a route and keeps pending on while the browser leaves.
 */
export function useAuthAction(fallback: string, initialError: string | null = null) {
  const router = useRouter();
  const action = useAsyncAction(fallback, initialError);

  const navigate = useCallback(
    (path: string): typeof NAVIGATING => {
      router.push(path);
      return NAVIGATING;
    },
    [router],
  );

  return { ...action, navigate };
}
