import "server-only";
import { verifyPassword } from "better-auth/crypto";
import { createPasswordCheckService } from "@/server/auth/password-check";
import { getPrisma } from "@/server/db/client";

function passwordCheckService() {
  return createPasswordCheckService({
    async findPasswordHash(userId) {
      const credential = await getPrisma().account.findFirst({
        where: { userId, providerId: "credential", password: { not: null } },
        select: { password: true },
      });
      return credential?.password ?? null;
    },
    verifyPassword: (hash, password) => verifyPassword({ hash, password }),
  });
}

export async function checkPasswordForUser(userId: string, password: string) {
  return passwordCheckService().check(userId, password);
}
