export function readSecondFactor(data: unknown): "otp" | "passkey" | null {
  if (!data || typeof data !== "object" || !("secondFactor" in data)) {
    return null;
  }
  if (data.secondFactor === "otp" || data.secondFactor === "passkey") {
    return data.secondFactor;
  }
  return null;
}

export function needsTwoFactor(data: unknown): boolean {
  return Boolean(
    data && typeof data === "object" && "twoFactorRedirect" in data && data.twoFactorRedirect,
  );
}

export function readAuthenticatorEnrollment(data: unknown): { totpURI: string; backupCodes: string[] } | null {
  if (!data || typeof data !== "object" || !("totpURI" in data) || typeof data.totpURI !== "string" || data.totpURI.length === 0) {
    return null;
  }
  const backupCodes =
    "backupCodes" in data && Array.isArray(data.backupCodes)
      ? data.backupCodes.filter((item): item is string => typeof item === "string")
      : [];
  return { totpURI: data.totpURI, backupCodes };
}

export function authenticatorSecret(totpURI: string): string {
  try {
    return new URL(totpURI).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}
