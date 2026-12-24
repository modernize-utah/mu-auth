"use client";

import { useCallback, useState } from "react";

/** Returned from a task to keep `pending` on, for example while the browser navigates away. */
export const KEEP_PENDING = "keep-pending";

type Outcome = typeof KEEP_PENDING | void;

/**
 * Runs one async step at a time and turns a thrown error into `error` text.
 */
export function useAsyncAction(fallback: string, initialError: string | null = null) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [message, setMessage] = useState<string | null>(null);

  const run = useCallback(
    async (task: () => Promise<Outcome>) => {
      setPending(true);
      setError(null);
      setMessage(null);
      try {
        if ((await task()) !== KEEP_PENDING) {
          setPending(false);
        }
      } catch (caught) {
        setError(caught instanceof Error && caught.message ? caught.message : fallback);
        setPending(false);
      }
    },
    [fallback],
  );

  const reset = useCallback(() => {
    setError(null);
    setMessage(null);
  }, []);

  return { pending, error, setError, message, setMessage, run, reset };
}
