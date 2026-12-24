export const queryKeys = {
  accounts: ["accounts"] as const,
  account: (accountId: string) => ["account", accountId] as const,
  directory: ["directory"] as const,
  sessions: ["sessions"] as const,
  profile: ["profile"] as const,
};
