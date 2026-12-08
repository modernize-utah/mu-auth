import { hasIdentityName } from "@/lib/identity";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type PasskeySignUpDetails = {
  name: string;
  email: string;
};

export function passkeySignUpContext(name: string, email: string): string {
  return JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase() });
}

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
