import { HttpError } from "@/server/http/errors";

export type AccountTargetInput = {
  userId?: string;
  username?: string;
};

export type AccountTargetUser = {
  id: string;
  username: string | null;
  parentUserId: string | null;
};

export type AccountTargetStore = {
  findById(id: string): Promise<AccountTargetUser | null>;
  findByUsername(username: string): Promise<AccountTargetUser | null>;
};

function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

export async function resolveSelfOrChild(
  store: AccountTargetStore,
  actorId: string,
  input: AccountTargetInput,
  forbidden: { message: string; code: string },
) {
  const actor = await store.findById(actorId);
  if (!actor) {
    throw new HttpError("Sign in required", 401);
  }

  const requestedId = input.userId?.trim() || undefined;
  const requestedUsername = input.username?.trim() ? normalizeUsername(input.username) : undefined;

  let target = actor;
  if (requestedId) {
    const found = await store.findById(requestedId);
    if (!found) {
      throw new HttpError("That account was not found.", 404, "NOT_FOUND");
    }
    target = found;
  } else if (requestedUsername) {
    const found = await store.findByUsername(requestedUsername);
    if (!found) {
      throw new HttpError("That account was not found.", 404, "NOT_FOUND");
    }
    target = found;
  }

  if (requestedId && requestedUsername && (target.id !== requestedId || target.username !== requestedUsername)) {
    throw new HttpError("userId and username must name the same account.", 400, "INVALID_REQUEST");
  }

  if (target.id !== actor.id && target.parentUserId !== actor.id) {
    throw new HttpError(forbidden.message, 403, forbidden.code);
  }

  return target;
}
