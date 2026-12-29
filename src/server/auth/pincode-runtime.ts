import "server-only";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { createPincodeService, type PincodeInput, type PincodeStore } from "@/server/auth/pincode";
import { getPrisma } from "@/server/db/client";

const pincodeSelect = {
  id: true,
  username: true,
  parentUserId: true,
  pincodeHash: true,
  pincodeFailedCount: true,
  pincodeLockedUntil: true,
} as const;

function prismaPincodeStore(): PincodeStore {
  const prisma = getPrisma();
  return {
    async findById(id) {
      return prisma.user.findFirst({
        where: { id },
        select: pincodeSelect,
      });
    },
    async findByUsername(username) {
      return prisma.user.findFirst({
        where: { username },
        select: pincodeSelect,
      });
    },
    async savePincode(userId, pincodeHash) {
      await prisma.user.updateMany({
        where: { id: userId },
        data: { pincodeHash, pincodeFailedCount: 0, pincodeLockedUntil: null },
      });
    },
    async recordFailure(userId, failedCount, lockedUntil) {
      await prisma.user.updateMany({
        where: { id: userId },
        data: { pincodeFailedCount: failedCount, pincodeLockedUntil: lockedUntil },
      });
    },
    async clearFailures(userId) {
      await prisma.user.updateMany({
        where: { id: userId },
        data: { pincodeFailedCount: 0, pincodeLockedUntil: null },
      });
    },
  };
}

function pincodeService() {
  return createPincodeService({
    store: prismaPincodeStore(),
    hashPincode: hashPassword,
    verifyPincode: (hash, pincode) => verifyPassword({ hash, password: pincode }),
  });
}

export async function createPincodeForUser(actorId: string, input: PincodeInput) {
  return pincodeService().create(actorId, input);
}

export async function authenticatePincodeForUser(actorId: string, input: PincodeInput) {
  return pincodeService().authenticate(actorId, input);
}

export async function updatePincodeForUser(actorId: string, input: PincodeInput) {
  return pincodeService().update(actorId, input);
}

export async function pincodeStatusForUser(actorId: string, input: { userId?: string; username?: string } = {}) {
  return pincodeService().status(actorId, input);
}
