export const profileSections = ["identity", "providers", "methods", "passkeys", "apps"] as const;
export type ProfileSection = (typeof profileSections)[number];

export function isProfileSection(value: string): value is ProfileSection {
  return (profileSections as readonly string[]).includes(value);
}

export const accountSections = ["application", "credentials", "mobile"] as const;
export type AccountSection = (typeof accountSections)[number];

export function isAccountSection(value: string): value is AccountSection {
  return (accountSections as readonly string[]).includes(value);
}

export const accountsSections = ["accounts", "create"] as const;
export type AccountsSection = (typeof accountsSections)[number];

export function isAccountsSection(value: string): value is AccountsSection {
  return (accountsSections as readonly string[]).includes(value);
}
