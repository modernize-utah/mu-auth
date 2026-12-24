import { ValidationError } from "@/server/tenancy/errors";

const HOSTNAME = /^(?:localhost|xn--[a-z0-9-]+|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeTitle(value: string): string {
  const title = value.trim();
  if (!title || title.length > 80) {
    throw new ValidationError("Title is required and must be 80 characters or fewer");
  }
  return title;
}

export function normalizeDescription(value: string): string {
  const description = value.trim();
  if (description.length > 280) {
    throw new ValidationError("Description must be 280 characters or fewer");
  }
  return description;
}

export function normalizeImageUrl(value: string | null | undefined): string | null {
  if (!value || !value.trim()) {
    return null;
  }
  const imageUrl = httpsUrl(value.trim());
  if (!imageUrl) {
    throw new ValidationError("Image URL must be an https URL");
  }
  return imageUrl;
}

function httpsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function normalizeDomain(value: string): string {
  const host = value
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
  if (!HOSTNAME.test(host) || host.includes("..")) {
    throw new ValidationError("Approved domains must be hostnames such as example.org");
  }
  return host;
}

export function normalizeCallback(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new ValidationError("Callback URLs must be absolute");
  }
  if (url.username || url.password) {
    throw new ValidationError("Callback URLs cannot include credentials");
  }
  if (url.hash) {
    throw new ValidationError("Callback URLs cannot include a fragment");
  }
  const localhost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && localhost)) {
    throw new ValidationError("Callback URLs must use https, except on localhost");
  }
  url.hash = "";
  return url.href;
}

export function normalizeAllowlistEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 320) {
    throw new ValidationError("Allowlist entries must be email addresses");
  }
  return email;
}

export function emailAllowed(allowlist: readonly string[], email: string): boolean {
  if (allowlist.length === 0) {
    return true;
  }
  return allowlist.includes(email.trim().toLowerCase());
}

export function hostAllowed(domains: readonly string[], hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function callbackAllowed(
  callbacks: readonly string[],
  domains: readonly string[],
  redirectUri: string,
): boolean {
  let canonical: string;
  try {
    canonical = normalizeCallback(redirectUri);
  } catch {
    return false;
  }
  if (!callbacks.includes(canonical)) {
    return false;
  }
  return hostAllowed(domains, new URL(canonical).hostname);
}

export function canManageAccount(role: string | null | undefined): role is "owner" | "admin" {
  return role === "owner" || role === "admin";
}

export function preferredManagedTenantId(
  memberships: readonly { tenantId?: string | null; role?: string | null }[],
): string | null {
  const managed = memberships.filter((row) => row.tenantId && canManageAccount(row.role));
  return managed.find((row) => row.role === "owner")?.tenantId ?? managed[0]?.tenantId ?? null;
}
