import { HttpError } from "@/server/http/errors";

export type AttemptStore = {
  /** Adds one attempt in the current window and returns the new total. */
  hit(key: string, windowMs: number, now: number): Promise<number>;
  reset(key: string): Promise<void>;
};

export type AttemptLimit = { max: number; windowMs: number };

export const CREDENTIAL_LIMIT: AttemptLimit = { max: 5, windowMs: 15 * 60 * 1000 };
export const EMAIL_COOLDOWN: AttemptLimit = { max: 1, windowMs: 30 * 1000 };
export const EMAIL_HOURLY: AttemptLimit = { max: 8, windowMs: 60 * 60 * 1000 };

export const TOO_MANY_ATTEMPTS = "Too many attempts. Wait a few minutes and try again.";

export async function takeAttempt(store: AttemptStore, key: string, limit: AttemptLimit, now = Date.now()) {
  if ((await store.hit(key, limit.windowMs, now)) > limit.max) {
    throw new HttpError(TOO_MANY_ATTEMPTS, 429, "TOO_MANY_ATTEMPTS");
  }
}

/** Counts an attempt before checking it, so parallel guesses cannot slip past the limit. */
export async function guardedAttempt(
  store: AttemptStore | undefined,
  key: string,
  check: () => Promise<boolean>,
  limit: AttemptLimit = CREDENTIAL_LIMIT,
): Promise<boolean> {
  if (!store) {
    return check();
  }
  await takeAttempt(store, key, limit);
  const accepted = await check();
  if (accepted) {
    await store.reset(key);
  }
  return accepted;
}
