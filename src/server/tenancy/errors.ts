export class TenantScopeError extends Error {
  readonly status = 404;

  constructor(message: string) {
    super(message);
    this.name = "TenantScopeError";
  }
}

export class ValidationError extends Error {
  readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}
