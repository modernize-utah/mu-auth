import "server-only";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { attemptStore } from "@/server/auth/challenge-store";
import { createPasswordCheckService } from "@/server/auth/password-check";
import { getPrisma } from "@/server/db/client";
import { createId } from "@/server/db/scoped";

const accountSelect = {
  id: true,
  username: true,
  parentUserId: true,
} as const;

function passwordCheckService() {
  const prisma = getPrisma();
  return createPasswordCheckService({
    attempts: attemptStore,
    store: {
      async findById(id) {
        return prisma.user.findFirst({
          where: { id },
          select: accountSelect,
        });
      },
      async findByUsername(username) {
        return prisma.user.findFirst({
          where: { username },
          select: accountSelect,
        });
      },
    },
    async findPasswordHash(userId) {
      const credential = await prisma.account.findFirst({
        where: { userId, providerId: "credential", password: { not: null } },
        select: { password: true },
      });
      return credential?.password ?? null;
    },
    verifyPassword: (hash, password) => verifyPassword({ hash, password }),
    hashPassword,
    async savePassword(userId, passwordHash) {
      const updated = await prisma.account.updateMany({
        where: { userId, providerId: "credential" },
        data: { password: passwordHash },
      });
      if (updated.count === 0) {
        await prisma.account.create({
          data: {
            id: createId("account"),
            accountId: userId,
            providerId: "credential",
            userId,
            password: passwordHash,
          },
        });
      }
    },
  });
}

export async function checkPasswordForUser(
  actorId: string,
  password: string,
  input: { userId?: string; username?: string } = {},
) {
  return passwordCheckService().check(actorId, password, input);
}

export async function changePasswordForUser(
  actorId: string,
  input: { currentPassword: string; newPassword: string; userId?: string; username?: string },
) {
  return passwordCheckService().change(actorId, input);
}

export async function setPasswordForUser(
  actorId: string,
  input: { password: string; userId?: string; username?: string },
) {
  return passwordCheckService().set(actorId, input);
}
