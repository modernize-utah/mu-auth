import { HttpError } from "@/server/http/errors";

const PINCODE = /^\d{6}$/;
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

export const CREATE_PINCODE_CONTRACT = {
  method: "POST",
  fields: {
    pincode: { type: "string", required: true, pattern: "^\\d{6}$" },
    userId: { type: "string", required: false },
    username: { type: "string", required: false },
  },
} as const;

export const AUTHENTICATE_PINCODE_CONTRACT = CREATE_PINCODE_CONTRACT;

export const UPDATE_PINCODE_CONTRACT = {
  ...CREATE_PINCODE_CONTRACT,
  method: "PATCH",
} as const;

export type PincodeInput = {
  pincode: string;
  userId?: string;
  username?: string;
};

export type PincodeUser = {
  id: string;
  username: string | null;
  parentUserId: string | null;
  pincodeHash: string | null;
  pincodeFailedCount: number;
  pincodeLockedUntil: Date | null;
};

export type PincodeStore = {
  findById(id: string): Promise<PincodeUser | null>;
  findByUsername(username: string): Promise<PincodeUser | null>;
  savePincode(userId: string, pincodeHash: string): Promise<void>;
  recordFailure(userId: string, failedCount: number, lockedUntil: Date | null): Promise<void>;
  clearFailures(userId: string): Promise<void>;
};

function requirePincode(value: string) {
  if (!PINCODE.test(value)) {
    throw new HttpError("Pincode must be six digits.", 400, "INVALID_REQUEST");
  }
  return value;
}

function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

async function resolveTarget(store: PincodeStore, actorId: string, input: PincodeInput) {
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
    throw new HttpError("A pincode can be used only for yourself or a child account.", 403, "PINCODE_FORBIDDEN");
  }

  return target;
}

export function createPincodeService(deps: {
  store: PincodeStore;
  hashPincode: (pincode: string) => Promise<string>;
  verifyPincode: (hash: string, pincode: string) => Promise<boolean>;
  now?: () => Date;
}) {
  const now = deps.now ?? (() => new Date());

  return {
    async create(actorId: string, input: PincodeInput) {
      const pincode = requirePincode(input.pincode);
      const target = await resolveTarget(deps.store, actorId, input);
      await deps.store.savePincode(target.id, await deps.hashPincode(pincode));
      return { status: true as const, userId: target.id };
    },

    async update(actorId: string, input: PincodeInput) {
      const pincode = requirePincode(input.pincode);
      const target = await resolveTarget(deps.store, actorId, input);
      if (!target.pincodeHash) {
        throw new HttpError("This account does not have a pincode.", 400, "PINCODE_NOT_SET");
      }
      await deps.store.savePincode(target.id, await deps.hashPincode(pincode));
      return { status: true as const, userId: target.id };
    },

    async authenticate(actorId: string, input: PincodeInput) {
      const pincode = requirePincode(input.pincode);
      const target = await resolveTarget(deps.store, actorId, input);
      if (!target.pincodeHash) {
        throw new HttpError("This account does not have a pincode.", 400, "PINCODE_NOT_SET");
      }

      const current = now();
      if (target.pincodeLockedUntil && target.pincodeLockedUntil > current) {
        throw new HttpError("This pincode is locked. Try again later.", 423, "PINCODE_LOCKED");
      }

      if (!(await deps.verifyPincode(target.pincodeHash, pincode))) {
        const failedCount = target.pincodeFailedCount + 1;
        const lockedUntil = failedCount >= MAX_FAILURES ? new Date(current.getTime() + LOCK_MS) : null;
        await deps.store.recordFailure(target.id, failedCount, lockedUntil);
        throw new HttpError("The pincode was not accepted.", 401, "INVALID_PINCODE");
      }

      if (target.pincodeFailedCount > 0 || target.pincodeLockedUntil) {
        await deps.store.clearFailures(target.id);
      }
      return { status: true as const };
    },
  };
}
