const storageKey = (accountId: string) => `mu-auth:client-secret:${accountId}`;

export function rememberClientSecret(accountId: string, secret: string) {
  sessionStorage.setItem(storageKey(accountId), secret);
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
}
