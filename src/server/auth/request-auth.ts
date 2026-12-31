import { defineRequestState } from "@better-auth/core/context";
import { APIError } from "better-auth/api";
import type { SessionAuth } from "@/lib/auth-strength";
import { HttpError } from "@/server/http/errors";

/** Carries facts learned during one request into the database hooks. */
export const requestAuth = defineRequestState<{ session: SessionAuth | null; verifiedEmail: string | null }>(() => ({
  session: null,
  verifiedEmail: null,
}));

export async function asAuthError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) {
      throw new APIError(error.status as 400, { message: error.message, code: error.code });
    }
    throw error;
  }
}
