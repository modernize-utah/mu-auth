import "server-only";
import { randomBytes } from "node:crypto";
import { hasIdentityName } from "@/lib/identity";
import type { PasskeySignUpDetails } from "@/lib/passkey-signup";

export const PASSKEY_EMAIL_TAKEN = "An account with that email already exists. Sign in instead.";
export const PASSKEY_SIGN_IN_AGAIN = "Sign in again before adding a passkey.";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type SessionUser = { id: string; name?: string | null; email?: string | null };
type FindUserByEmail = (email: string) => Promise<{ id: string } | null>;

export function readPasskeySignUpContext(
  context: string | null | undefined,
): { ok: true; details: PasskeySignUpDetails } | { ok: false; message: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(context ?? "");
  } catch {
    return { ok: false, message: "Enter your name and email before creating a passkey." };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, message: "Enter your name and email before creating a passkey." };
  }
  const record = parsed as { name?: unknown; email?: unknown };
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const email = typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
  if (!hasIdentityName(name)) {
    return { ok: false, message: "Name is required and must be 80 characters or fewer." };
  }
  if (!EMAIL.test(email) || email.length > 320) {
    return { ok: false, message: "Enter a valid email address." };
  }
  return { ok: true, details: { name, email } };
}

export function passkeyRelyingParty(baseURL: string | undefined): { rpID: string; origin: string | string[] } {
  if (!baseURL) {
    return { rpID: "localhost", origin: "http://localhost:3000" };
  }
  let url: URL;
  try {
    url = new URL(baseURL);
  } catch {
    return { rpID: "localhost", origin: "http://localhost:3000" };
  }
  if (url.hostname === "mu-auth.org" || url.hostname === "www.mu-auth.org") {
    return { rpID: "mu-auth.org", origin: ["https://mu-auth.org", "https://www.mu-auth.org"] };
  }
  return { rpID: url.hostname, origin: url.origin };
}

type RequireProof = (email: string) => Promise<unknown>;

async function parseNewPasskeyUser(
  context: string | null | undefined,
  findUserByEmail: FindUserByEmail,
  requireProof: RequireProof,
): Promise<PasskeySignUpDetails> {
  if (!context?.trim()) {
    throw new Error(PASSKEY_SIGN_IN_AGAIN);
  }
  const parsed = readPasskeySignUpContext(context);
  if (!parsed.ok) {
    throw new Error(parsed.message);
  }
  await requireProof(parsed.details.email);
  if (await findUserByEmail(parsed.details.email)) {
    throw new Error(PASSKEY_EMAIL_TAKEN);
  }
  return parsed.details;
}

export async function resolvePasskeyRegistration(input: {
  context: string | null | undefined;
  sessionUser: SessionUser | null;
  findUserByEmail: FindUserByEmail;
  requireProof: RequireProof;
}): Promise<{ id: string; name: string; displayName: string }> {
  if (input.sessionUser?.id) {
    const name = input.sessionUser.email || input.sessionUser.name || input.sessionUser.id;
    return { id: input.sessionUser.id, name, displayName: name };
  }
  const details = await parseNewPasskeyUser(input.context, input.findUserByEmail, input.requireProof);
  return { id: randomBytes(24).toString("base64url"), name: details.email, displayName: details.name };
}

export async function createPasskeyRegistrationUser(input: {
  context: string | null | undefined;
  userId: string;
  sessionUserId: string | null;
  findUserByEmail: FindUserByEmail;
  requireProof: RequireProof;
  createUser: (user: { id: string; name: string; email: string; emailVerified: boolean }) => Promise<unknown>;
}): Promise<void> {
  if (input.sessionUserId) {
    return;
  }
  const details = await parseNewPasskeyUser(input.context, input.findUserByEmail, input.requireProof);
  await input.createUser({ id: input.userId, name: details.name, email: details.email, emailVerified: true });
}
