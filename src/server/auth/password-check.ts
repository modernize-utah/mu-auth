import { resolveSelfOrChild, type AccountTargetInput, type AccountTargetStore } from "@/server/auth/account-target";
import { guardedAttempt, type AttemptStore } from "@/server/auth/attempts";
import { HttpError } from "@/server/http/errors";

export const CHECK_PASSWORD_CONTRACT = {
  method: "POST",
  fields: {
    password: { type: "string", required: true, minLength: 12, maxLength: 128 },
    userId: { type: "string", required: false },
    username: { type: "string", required: false },
  },
} as const;

export const CHANGE_PASSWORD_CONTRACT = {
  method: "POST",
  fields: {
    currentPassword: { type: "string", required: true, minLength: 12, maxLength: 128 },
    newPassword: { type: "string", required: true, minLength: 12, maxLength: 128 },
    userId: { type: "string", required: false },
    username: { type: "string", required: false },
  },
} as const;

export const SET_PASSWORD_CONTRACT = {
  method: "POST",
  fields: {
    password: { type: "string", required: true, minLength: 12, maxLength: 128 },
    userId: { type: "string", required: false },
    username: { type: "string", required: false },
  },
} as const;

export type PasswordTargetInput = AccountTargetInput & {
  password: string;
};

export type ChangePasswordInput = AccountTargetInput & {
  currentPassword: string;
  newPassword: string;
};

export type SetPasswordInput = AccountTargetInput & {
  password: string;
};

function requirePassword(value: string) {
  if (value.length < 12 || value.length > 128) {
    throw new HttpError("Password must be 12 to 128 characters.", 400, "INVALID_REQUEST");
  }
  return value;
}

const PASSWORD_FORBIDDEN = {
  message: "A password can be used only for yourself or a child account.",
  code: "PASSWORD_FORBIDDEN",
};

export function createPasswordCheckService(deps: {
  store: AccountTargetStore;
  attempts?: AttemptStore;
  findPasswordHash: (userId: string) => Promise<string | null>;
  verifyPassword: (hash: string, password: string) => Promise<boolean>;
  savePassword?: (userId: string, passwordHash: string) => Promise<void>;
  hashPassword?: (password: string) => Promise<string>;
}) {
  async function resolveTarget(actorId: string, input: AccountTargetInput) {
    return resolveSelfOrChild(deps.store, actorId, input, PASSWORD_FORBIDDEN);
  }

  async function verifyTargetPassword(userId: string, password: string) {
    const candidate = requirePassword(password);
    const hash = await deps.findPasswordHash(userId);
    if (!hash) {
      throw new HttpError("This account does not have a password.", 400, "PASSWORD_NOT_SET");
    }
    if (!(await guardedAttempt(deps.attempts, `check-password:${userId}`, () => deps.verifyPassword(hash, candidate)))) {
      throw new HttpError("The password was not accepted.", 401, "INVALID_PASSWORD");
    }
  }

  return {
    async check(actorId: string, password: string, input: AccountTargetInput = {}) {
      const target = await resolveTarget(actorId, input);
      await verifyTargetPassword(target.id, password);
      return { status: true as const };
    },

    async change(actorId: string, input: ChangePasswordInput) {
      if (!deps.savePassword || !deps.hashPassword) {
        throw new HttpError("Password changes are not configured.", 503);
      }
      const target = await resolveTarget(actorId, input);
      await verifyTargetPassword(target.id, input.currentPassword);
      const next = requirePassword(input.newPassword);
      if (next === input.currentPassword) {
        throw new HttpError("Choose a different password.", 400, "INVALID_REQUEST");
      }
      await deps.savePassword(target.id, await deps.hashPassword(next));
      return { status: true as const, userId: target.id };
    },

    async set(actorId: string, input: SetPasswordInput) {
      if (!deps.savePassword || !deps.hashPassword) {
        throw new HttpError("Password changes are not configured.", 503);
      }
      if (!input.userId?.trim() && !input.username?.trim()) {
        throw new HttpError("Name the child account.", 400, "INVALID_REQUEST");
      }
      const target = await resolveTarget(actorId, input);
      if (target.parentUserId !== actorId) {
        throw new HttpError("A parent can set a password only for a child account.", 403, "PASSWORD_FORBIDDEN");
      }
      await deps.savePassword(target.id, await deps.hashPassword(requirePassword(input.password)));
      return { status: true as const, userId: target.id };
    },
  };
}
