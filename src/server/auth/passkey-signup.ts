import { randomBytes } from "node:crypto";
import { readPasskeySignUpContext } from "@/lib/passkey-signup";

export const PASSKEY_EMAIL_TAKEN = "An account with that email already exists. Sign in instead.";
export const PASSKEY_SIGN_IN_AGAIN = "Sign in again before adding a passkey.";

type SessionUser = { id: string; name?: string | null; email?: string | null };

function reject(message: string): never {
  throw new Error(message);
}

function newUserId() {
  return randomBytes(24).toString("base64url");
}

export async function resolvePasskeyRegistration(input: {
  context: string | null | undefined;
  sessionUser: SessionUser | null;
  findUserByEmail: (email: string) => Promise<{ id: string } | null>;
}): Promise<{ id: string; name: string; displayName: string }> {
  if (input.sessionUser?.id) {
    const name = input.sessionUser.email || input.sessionUser.name || input.sessionUser.id;
    return { id: input.sessionUser.id, name, displayName: name };
  }
  if (!input.context?.trim()) {
    reject(PASSKEY_SIGN_IN_AGAIN);
  }
  const parsed = readPasskeySignUpContext(input.context);
  if (!parsed.ok) {
    reject(parsed.message);
  }
  const existing = await input.findUserByEmail(parsed.details.email);
  if (existing) {
    reject(PASSKEY_EMAIL_TAKEN);
  }
  return { id: newUserId(), name: parsed.details.name, displayName: parsed.details.email };
}

export async function createPasskeyRegistrationUser(input: {
  context: string | null | undefined;
  userId: string;
  sessionUserId: string | null;
  findUserByEmail: (email: string) => Promise<{ id: string } | null>;
  createUser: (user: { id: string; name: string; email: string; emailVerified: boolean }) => Promise<unknown>;
}): Promise<void> {
  if (input.sessionUserId) {
    return;
  }
  if (!input.context?.trim()) {
    reject(PASSKEY_SIGN_IN_AGAIN);
  }
  const parsed = readPasskeySignUpContext(input.context);
  if (!parsed.ok) {
    reject(parsed.message);
  }
  const existing = await input.findUserByEmail(parsed.details.email);
  if (existing) {
    reject(PASSKEY_EMAIL_TAKEN);
  }
  await input.createUser({
    id: input.userId,
    name: parsed.details.name,
    email: parsed.details.email,
    emailVerified: false,
  });
}
