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

export function authPageHref(page: "/sign-in" | "/sign-up" | "/sign-in/child", clientId: string | null, returnTo: string | null) {
  const params = new URLSearchParams();
  if (clientId) {
    params.set("client_id", clientId);
  }
  if (returnTo) {
    params.set("return_to", returnTo);
  }
  const query = params.toString();
  return query ? `${page}?${query}` : page;
}

export const LAST_METHOD_COOKIE = "mu_last_method";
export const SETUP_SKIPPED_COOKIE = "mu_setup_skipped";

export function readCookie(header: string | null | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      return rest.join("=");
    }
  }
  return null;
}

/** The application a return path belongs to, looking one level into nested return paths. */
export function clientIdFromPath(path: string | null | undefined): string | null {
  let current = path ?? null;
  for (let depth = 0; current && depth < 3; depth += 1) {
    const params = new URLSearchParams(current.split("?").slice(1).join("?"));
    const clientId = params.get("client_id");
    if (clientId) {
      return clientId;
    }
    current = params.get("return_to");
  }
  return null;
}
