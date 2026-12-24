import { useCallback, useSyncExternalStore } from "react";

const storageKey = (accountId: string) => `mu-auth:client-secret:${accountId}`;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function rememberClientSecret(accountId: string, secret: string) {
  sessionStorage.setItem(storageKey(accountId), secret);
  notify();
}

export function readClientSecret(accountId: string): string | null {
  try {
    return sessionStorage.getItem(storageKey(accountId));
  } catch {
    return null;
  }
}

export function forgetClientSecret(accountId: string) {
  sessionStorage.removeItem(storageKey(accountId));
  notify();
}

/** The issued secret for this tab, read from sessionStorage after hydration. */
export function useClientSecret(accountId: string): string | null {
  const read = useCallback(() => readClientSecret(accountId), [accountId]);
  return useSyncExternalStore(subscribe, read, () => null);
}
