const USERNAME = /^[a-zA-Z0-9_.]{3,30}$/;

export function hasIdentityName(name: string | null | undefined): boolean {
  const value = name?.trim() ?? "";
  return value.length > 0 && value.length <= 80;
}

export function hasIdentityUsername(username: string | null | undefined): boolean {
  const value = username?.trim() ?? "";
  return USERNAME.test(value);
}

export function identityNeedsDetails(user: {
  name?: string | null;
  username?: string | null;
}): boolean {
  return !hasIdentityName(user.name) || !hasIdentityUsername(user.username);
}

export function suggestedUsername(email: string, name: string): string {
  const local = email.split("@")[0] ?? "";
  const source = local || name;
  const cleaned = source.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 30);
  return USERNAME.test(cleaned) ? cleaned : "";
}
