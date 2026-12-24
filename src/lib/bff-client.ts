import type { BffError } from "@/lib/bff-types";

export class BffRequestError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "BffRequestError";
    this.status = status;
    this.code = code;
  }
}

type BffInit = Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit };

/**
 * Calls a backend-for-frontend route and throws `BffRequestError` with the server's message when it fails.
 */
export async function bffFetch<T>(path: string, init: BffInit = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const response = await fetch(path, {
    ...rest,
    headers: json === undefined ? headers : { "content-type": "application/json", ...headers },
    body: json === undefined ? init.body : JSON.stringify(json),
  });
  if (response.status === 204) {
    return undefined as T;
  }
  const body = (await response.json().catch(() => ({}))) as T & Partial<BffError>;
  if (!response.ok) {
    throw new BffRequestError(body.error ?? "Request failed", response.status, body.code);
  }
  return body;
}

export function multipartBody(config: unknown, file?: File | null) {
  const body = new FormData();
  body.set("config", JSON.stringify(config));
  if (file) {
    body.set("file", file);
  }
  return body;
}
