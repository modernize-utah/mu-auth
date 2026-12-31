import * as z from "zod";
import type { AccountAction } from "@/lib/bff-types";
import { isPlaceholderEmail } from "@/lib/identity";
import { canDisconnectProvider, requireRecentSignIn } from "@/server/auth/auth-policy";
import { restrictedChildMustUseChildSignIn } from "@/server/auth/child-accounts";
import { HttpError } from "@/server/http/errors";

export const DELETE_CONFIRMATION = "DELETE";

export const accountActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("disconnect-provider"), id: z.string().min(1) }),
  z.object({ action: z.literal("disconnect-app"), id: z.string().min(1) }),
  z.object({ action: z.literal("set-password"), password: z.string().min(12).max(128), currentPassword: z.string().max(128).optional() }),
  z.object({ action: z.literal("delete-account"), confirm: z.string(), childId: z.string().optional() }),
]);

export type ManagedIdentity = {
  id: string;
  email: string;
  parentUserId: string | null;
  allowOauth: boolean;
  factorEmailPassword: boolean;
  factorPasskey: boolean;
  factorOtp: boolean;
  factorProvider: boolean;
  providers: Array<{ id: string; providerId: string }>;
  hasPassword: boolean;
  hasPasskey: boolean;
  childIds: string[];
};

export type AccountActionStore = {
  load(userId: string): Promise<ManagedIdentity | null>;
  disconnectProvider(userId: string, id: string): Promise<void>;
  disconnectApp(userId: string, tenantId: string): Promise<boolean>;
  setPassword(userId: string, password: string): Promise<void>;
  changePassword(userId: string, currentPassword: string, newPassword: string): Promise<unknown>;
  deleteIdentity(userId: string): Promise<string>;
};

export function assertMayDeleteSelf(identity: { parentUserId: string | null }, authTime: Date | null | undefined) {
  if (identity.parentUserId) {
    throw new HttpError("Ask your parent to delete this account.", 403, "ASK_PARENT");
  }
  requireRecentSignIn(authTime);
}

export async function performAccountAction(
  store: AccountActionStore,
  session: { userId: string; authTime: Date | null },
  input: AccountAction,
): Promise<{ confirmationCode?: string; signedOut?: boolean }> {
  const me = await store.load(session.userId);
  if (!me) {
    throw new HttpError("Sign in required", 401);
  }
  switch (input.action) {
    case "disconnect-app":
      if (!(await store.disconnectApp(me.id, input.id))) {
        throw new HttpError("That app is not connected.", 404, "NOT_FOUND");
      }
      return {};
    case "disconnect-provider": {
      if (!me.providers.some((item) => item.id === input.id)) {
        throw new HttpError("That provider is not connected.", 404, "NOT_FOUND");
      }
      const allowed = canDisconnectProvider({
        otherProviders: me.factorProvider ? me.providers.length - 1 : 0,
        password: me.hasPassword && me.factorEmailPassword,
        passkey: me.hasPasskey && me.factorPasskey,
        emailCode: me.factorOtp && !isPlaceholderEmail(me.email),
      });
      if (!allowed) {
        throw new HttpError("Add another way to sign in before disconnecting this provider.", 409, "LAST_FACTOR");
      }
      await store.disconnectProvider(me.id, input.id);
      return {};
    }
    case "set-password":
      if (restrictedChildMustUseChildSignIn(me)) {
        throw new HttpError("Ask your parent to change your password.", 403, "ASK_PARENT");
      }
      if (me.hasPassword) {
        await store.changePassword(me.id, input.currentPassword ?? "", input.password);
      } else {
        requireRecentSignIn(session.authTime);
        await store.setPassword(me.id, input.password);
      }
      return {};
    case "delete-account": {
      assertMayDeleteSelf(me, session.authTime);
      if (input.confirm.trim() !== DELETE_CONFIRMATION) {
        throw new HttpError(`Type ${DELETE_CONFIRMATION} to confirm.`, 400, "CONFIRMATION_REQUIRED");
      }
      if (input.childId && !me.childIds.includes(input.childId)) {
        throw new HttpError("That child account was not found.", 404, "NOT_FOUND");
      }
      const confirmationCode = await store.deleteIdentity(input.childId ?? me.id);
      return { confirmationCode, signedOut: !input.childId };
    }
  }
}
