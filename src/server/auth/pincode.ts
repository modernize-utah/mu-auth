import { resolveSelfOrChild } from "@/server/auth/account-target";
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

async function resolveTarget(store: PincodeStore, actorId: string, input: PincodeInput) {
  const target = await resolveSelfOrChild(store, actorId, input, {
    message: "A pincode can be used only for yourself or a child account.",
    code: "PINCODE_FORBIDDEN",
  });
  const full = await store.findById(target.id);
  if (!full) {
    throw new HttpError("That account was not found.", 404, "NOT_FOUND");
  }
  return full;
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

    async status(actorId: string, input: { userId?: string; username?: string } = {}) {
      const target = await resolveSelfOrChild(deps.store, actorId, input, {
        message: "A pincode can be used only for yourself or a child account.",
        code: "PINCODE_FORBIDDEN",
      });
      const full = await deps.store.findById(target.id);
      if (!full) {
        throw new HttpError("That account was not found.", 404, "NOT_FOUND");
      }
      return { hasPincode: Boolean(full.pincodeHash), userId: full.id };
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
