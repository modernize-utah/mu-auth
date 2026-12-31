import { hasIdentityUsername } from "@/lib/identity";
import { childAccountEmailFor, isSyntheticChildEmail } from "@/server/auth/child-accounts";
import { HttpError } from "@/server/http/errors";

export const UPDATE_USERNAME_CONTRACT = {
  method: "POST",
  fields: {
    username: { type: "string", required: true, minLength: 3, maxLength: 30 },
  },
} as const;

export type UsernameUpdateUser = {
  id: string;
  username: string | null;
  email: string;
  parentUserId: string | null;
};

export type UsernameUpdateStore = {
  findById(id: string): Promise<UsernameUpdateUser | null>;
  findByUsername(username: string): Promise<UsernameUpdateUser | null>;
  findByEmail(email: string): Promise<{ id: string } | null>;
  saveUsername(userId: string, username: string, email?: string): Promise<void>;
};

function requireUsername(value: string) {
  const username = value.trim().toLowerCase();
  if (!hasIdentityUsername(username)) {
    throw new HttpError("Username must be 3 to 30 letters, numbers, dots, or underscores.", 400, "INVALID_REQUEST");
  }
  return username;
}

export function createUsernameUpdateService(deps: { store: UsernameUpdateStore }) {
  return {
    async update(actorId: string, input: { username: string }) {
      const actor = await deps.store.findById(actorId);
      if (!actor) {
        throw new HttpError("Sign in required", 401);
      }

      const username = requireUsername(input.username);
      if (actor.username === username) {
        return { status: true as const, userId: actor.id, username, email: actor.email };
      }

      const taken = await deps.store.findByUsername(username);
      if (taken && taken.id !== actor.id) {
        throw new HttpError("That username is already taken.", 409, "USERNAME_TAKEN");
      }

      let email: string | undefined;
      if (isSyntheticChildEmail(actor.email)) {
        email = childAccountEmailFor(username);
        const emailOwner = await deps.store.findByEmail(email);
        if (emailOwner && emailOwner.id !== actor.id) {
          throw new HttpError("That email is already taken.", 409, "EMAIL_TAKEN");
        }
      }

      await deps.store.saveUsername(actor.id, username, email);
      return { status: true as const, userId: actor.id, username, email: email ?? actor.email };
    },
  };
}
