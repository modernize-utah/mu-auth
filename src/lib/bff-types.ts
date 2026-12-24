import type { AuthFactorSettings, FactorCapabilities } from "@/lib/auth-factors";

export type BffError = { error: string; code?: string };

export type PortalAccount = {
  id: string;
  slug: string;
  title: string;
  description: string;
  imageUrl: string | null;
  clientId: string;
  domains: string[];
  callbacks: string[];
  allowlist: string[];
  role: "owner" | "admin" | "member";
  hasClientSecret: boolean;
  clientSecret?: string | null;
};

export type AccountsResponse = { accounts: PortalAccount[] };
export type AccountResponse = { account: PortalAccount };

export type SessionRow = {
  id: string;
  accountId: string;
  accountTitle: string;
  authenticator: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

export type SessionsResponse = { sessions: SessionRow[] };

export type ProviderConnection = { providerId: string; label: string };

export type DirectoryUser = {
  userId: string;
  name: string;
  email: string;
  username: string | null;
  image: string | null;
  role: string;
  connections: ProviderConnection[];
};

export type DirectoryResponse = {
  account: { id: string; title: string };
  users: DirectoryUser[];
};

export type ProfilePasskey = {
  id: string;
  name: string | null;
  deviceType: string;
  backedUp: boolean;
  aaguid: string | null;
  createdAt: string | null;
};

export type ProfileResponse = {
  user: { id: string; name: string; email: string; username: string | null; image: string | null } | null;
  authenticator: string | null;
  twoFactorEnabled: boolean;
  factors: AuthFactorSettings | null;
  factorCapabilities: FactorCapabilities;
  passkeys: ProfilePasskey[];
  connections: Array<ProviderConnection & { createdAt: string }>;
};

export type FactorsResponse = { factors: AuthFactorSettings; capabilities: FactorCapabilities };
