export const DATABASE_UNAVAILABLE = "Sign-in is not configured on this server.";

export class HttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export class StorageUnavailableError extends Error {
  readonly status = 503;

  constructor(message = "Image storage is not configured on this server.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}
