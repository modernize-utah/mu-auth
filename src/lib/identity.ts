const USERNAME = /^[a-zA-Z0-9_.]{3,30}$/;

export function hasIdentityName(name: string | null | undefined): boolean {
  const value = name?.trim() ?? "";
  return value.length > 0 && value.length <= 80;
}

export function hasIdentityUsername(username: string | null | undefined): boolean {
  const value = username?.trim() ?? "";
  return USERNAME.test(value);
}

export function identityNeedsDetails(user: { name?: string | null; username?: string | null }): boolean {
  return !hasIdentityName(user.name);
}

export const APPLE_PLACEHOLDER_NAME = "Apple user";

export function isAppleRelayEmail(email: string | null | undefined): boolean {
  return /@privaterelay\.appleid\.com$/i.test(email?.trim() ?? "");
}

/** Addresses mu-auth made up because the person or provider gave none. */
export function isPlaceholderEmail(email: string | null | undefined): boolean {
  return /@(?:child\.accounts\.invalid|apple\.accounts\.invalid|users\.instagram\.com)$/i.test(email?.trim() ?? "");
}
