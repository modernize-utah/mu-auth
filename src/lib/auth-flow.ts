import type { Authenticator } from "@/lib/auth-providers";

export type AuthClientError = { message?: string } | null | undefined;

export class AuthFlowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthFlowError";
  }
}

export function errorText(error: AuthClientError, fallback: string) {
  const message = error?.message || fallback;
  if (message === "Unauthorized") {
    return "Your sign-in expired. Sign out, sign in again, and try once more.";
  }
  return message;
}

/**
 * Returns the data from an auth client result, or throws its error message.
 */
export function unwrap<T>(result: { data?: T | null; error?: AuthClientError }, fallback: string): T | null | undefined {
  if (result.error) {
    throw new AuthFlowError(errorText(result.error, fallback));
  }
  return result.data;
}

export function continuePath(authenticator: Authenticator, returnTo: string | null) {
  const params = new URLSearchParams({ authenticator });
  if (returnTo) {
    params.set("return_to", returnTo);
  }
  return `/auth/continue?${params.toString()}`;
}

export function authPageHref(page: "/sign-in" | "/sign-up", clientId: string | null, returnTo: string | null) {
  if (!clientId) {
    return page;
  }
  const params = new URLSearchParams({ client_id: clientId });
  if (returnTo) {
    params.set("return_to", returnTo);
  }
  return `${page}?${params.toString()}`;
}
