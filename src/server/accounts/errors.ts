export class AccountAccessError extends Error {
  readonly status: 403 | 404;

  constructor(message: string, status: 403 | 404) {
    super(message);
    this.name = "AccountAccessError";
    this.status = status;
  }
}
