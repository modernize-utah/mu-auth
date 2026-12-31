import "server-only";
import { createUsernameUpdateService } from "@/server/auth/username-update";
import { getPrisma } from "@/server/db/client";

const accountSelect = {
  id: true,
  username: true,
  email: true,
  parentUserId: true,
} as const;

function usernameUpdateService() {
  const prisma = getPrisma();
  return createUsernameUpdateService({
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
      async findByEmail(email) {
        return prisma.user.findFirst({
          where: { email: { equals: email, mode: "insensitive" } },
          select: { id: true },
        });
      },
      async saveUsername(userId, username, email) {
        await prisma.user.updateMany({
          where: { id: userId },
          data: {
            username,
            displayUsername: username,
            ...(email ? { email } : {}),
          },
        });
      },
    },
  });
}

export async function updateUsernameForUser(actorId: string, input: { username: string }) {
  return usernameUpdateService().update(actorId, input);
}
