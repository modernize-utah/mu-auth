export const queryKeys = {
  notes: ["notes"] as const,
  brand: ["brand"] as const,
  accounts: ["accounts"] as const,
  account: (accountId: string) => ["account", accountId] as const,
  directory: ["directory"] as const,
  sessions: ["sessions"] as const,
  profile: ["profile"] as const,
};
