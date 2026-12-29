import "server-only";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import {
  createChildAccountService,
  isSyntheticChildEmail,
  type ChildAccountRecord,
  type ChildAccountStore,
  type CreateChildInput,
} from "@/server/auth/child-accounts";
import { sendAuthEmail } from "@/server/auth/mailer";
import { getPrisma } from "@/server/db/client";
import { createId } from "@/server/db/scoped";
import { ensurePersonalTenant } from "@/server/db/records";

function prismaChildAccountStore(): ChildAccountStore {
  const prisma = getPrisma();
  return {
    async findParentById(id) {
      return prisma.user.findFirst({
        where: { id },
        select: { id: true, email: true, parentUserId: true },
      });
    },
    async findByEmail(email) {
      return prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      });
    },
    async findByUsername(username) {
      const user = await prisma.user.findFirst({
        where: { username },
        select: {
          id: true,
          email: true,
          username: true,
          name: true,
          parentUserId: true,
          allowOauth: true,
        },
      });
      if (!user?.username || !user.parentUserId) {
        return null;
      }
      const credential = await prisma.account.findFirst({
        where: { userId: user.id, providerId: "credential", password: { not: null } },
        select: { password: true },
      });
      if (!credential?.password) {
        return null;
      }
      return {
        id: user.id,
        email: user.email,
        username: user.username,
        name: user.name,
        parentUserId: user.parentUserId,
        allowOauth: user.allowOauth,
        passwordHash: credential.password,
      } satisfies ChildAccountRecord;
    },
    async createChild(input) {
      const userId = createId("user");
      await prisma.$transaction(async (tx) => {
        await tx.user.create({
          data: {
            id: userId,
            name: input.name,
            email: input.email,
            emailVerified: false,
            username: input.username,
            displayUsername: input.username,
            parentUserId: input.parentUserId,
            allowOauth: input.allowOauth,
            factorEmailPassword: true,
            factorProvider: input.allowOauth,
            factorOtp: input.allowOauth || !isSyntheticChildEmail(input.email),
            factorPasskey: input.allowOauth,
            factorEmailAuthenticator: false,
          },
        });
        await tx.account.create({
          data: {
            id: createId("account"),
            accountId: userId,
            providerId: "credential",
            userId,
            password: input.passwordHash,
          },
        });
      });
      await ensurePersonalTenant({ id: userId, email: input.email, name: input.name });
      return {
        id: userId,
        email: input.email,
        username: input.username,
        name: input.name,
        parentUserId: input.parentUserId,
        allowOauth: input.allowOauth,
        passwordHash: input.passwordHash,
      };
    },
  };
}

function childAccountService() {
  return createChildAccountService({
    store: prismaChildAccountStore(),
    hashPassword,
    verifyPassword: (hash, password) => verifyPassword({ hash, password }),
    sendEmail: sendAuthEmail,
  });
}

export async function createChildForParent(parentUserId: string, input: CreateChildInput) {
  return childAccountService().create(parentUserId, input);
}

export async function signInChildAccount(input: { parentAccountEmail: string; username: string; password: string }) {
  return childAccountService().signIn(input);
}

export async function readChildSignInFlags(userId: string) {
  return getPrisma().user.findFirst({
    where: { id: userId },
    select: { parentUserId: true, allowOauth: true, email: true },
  });
}

export async function findChildSignInFlagsByEmail(email: string) {
  return getPrisma().user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, parentUserId: true, allowOauth: true, email: true },
  });
}
