export const SINGLE_FACTORS = ["email-password", "provider", "otp", "passkey", "email-authenticator"] as const;

export type SingleFactor = (typeof SINGLE_FACTORS)[number];

export const SECOND_FACTORS = ["authenticator", "otp", "passkey"] as const;

export type SecondFactor = (typeof SECOND_FACTORS)[number];

export type AuthFactorSettings = {
  singleFactors: SingleFactor[];
  secondFactor: SecondFactor | null;
};

export type FactorCapabilities = {
  hasPassword: boolean;
  hasAuthenticator: boolean;
  hasPasskey: boolean;
};

export type FactorFlags = {
  factorEmailPassword: boolean;
  factorProvider: boolean;
  factorOtp: boolean;
  factorPasskey: boolean;
  factorEmailAuthenticator: boolean;
  secondFactor: string | null;
};

export const DEFAULT_AUTH_FACTORS: AuthFactorSettings = {
  singleFactors: ["email-password", "provider", "otp", "passkey"],
  secondFactor: null,
};

const SINGLE_FACTOR_SET = new Set<string>(SINGLE_FACTORS);

export function isSingleFactor(value: string): value is SingleFactor {
  return SINGLE_FACTOR_SET.has(value);
}

export function isSecondFactor(value: string): value is SecondFactor {
  return (SECOND_FACTORS as readonly string[]).includes(value);
}

export function normalizeFactors(settings: AuthFactorSettings, capabilities: FactorCapabilities): AuthFactorSettings {
  const singleFactors = settings.singleFactors.filter((factor) => {
    if (factor === "email-password") {
      return capabilities.hasPassword;
    }
    if (factor === "passkey") {
      return capabilities.hasPasskey;
    }
    if (factor === "email-authenticator") {
      return capabilities.hasAuthenticator;
    }
    return true;
  });
  const available = singleFactors.length > 0 ? singleFactors : (["otp"] as SingleFactor[]);
  let secondFactor = available.includes("email-password") ? settings.secondFactor : null;
  if (secondFactor === "authenticator" && !capabilities.hasAuthenticator) {
    secondFactor = null;
  }
  if (secondFactor === "passkey" && !capabilities.hasPasskey) {
    secondFactor = null;
  }
  return { singleFactors: available, secondFactor };
}

export function settingsFromFlags(flags: FactorFlags): AuthFactorSettings {
  const singleFactors: SingleFactor[] = [];
  if (flags.factorEmailPassword) {
    singleFactors.push("email-password");
  }
  if (flags.factorProvider) {
    singleFactors.push("provider");
  }
  if (flags.factorOtp) {
    singleFactors.push("otp");
  }
  if (flags.factorPasskey) {
    singleFactors.push("passkey");
  }
  if (flags.factorEmailAuthenticator) {
    singleFactors.push("email-authenticator");
  }
  return {
    singleFactors,
    secondFactor: flags.secondFactor && isSecondFactor(flags.secondFactor) ? flags.secondFactor : null,
  };
}

export type FactorChange =
  | { ok: true; settings: AuthFactorSettings; twoFactorEnabled: boolean }
  | { ok: false; code: "INVALID" | "LAST_FACTOR" | "PASSWORD_REQUIRED" | "PASSKEY_REQUIRED" | "AUTHENTICATOR_REQUIRED"; message: string };

export function changeFactors(input: { singleFactors: unknown; secondFactor: unknown }, capabilities: FactorCapabilities): FactorChange {
  if (!Array.isArray(input.singleFactors) || !input.singleFactors.every((item) => typeof item === "string" && isSingleFactor(item))) {
    return { ok: false, code: "INVALID", message: "Choose a sign-in method from the list." };
  }
  const singleFactors = [...new Set(input.singleFactors)];
  if (singleFactors.length === 0) {
    return { ok: false, code: "LAST_FACTOR", message: "Keep at least one way to sign in." };
  }
  let secondFactor: SecondFactor | null = null;
  if (typeof input.secondFactor === "string" && input.secondFactor.length > 0) {
    if (!isSecondFactor(input.secondFactor)) {
      return { ok: false, code: "INVALID", message: "Choose an authenticator app, an email code, or a passkey for the second step." };
    }
    secondFactor = input.secondFactor;
  } else if (input.secondFactor !== null && input.secondFactor !== undefined && input.secondFactor !== "") {
    return { ok: false, code: "INVALID", message: "Choose an authenticator app, an email code, or a passkey for the second step." };
  }
  if (!singleFactors.includes("email-password")) {
    secondFactor = null;
  }
  if (singleFactors.includes("email-password") && !capabilities.hasPassword) {
    return { ok: false, code: "PASSWORD_REQUIRED", message: "Add a password before using email and password." };
  }
  if ((singleFactors.includes("passkey") || secondFactor === "passkey") && !capabilities.hasPasskey) {
    return { ok: false, code: "PASSKEY_REQUIRED", message: "Add a passkey before using one to sign in." };
  }
  if ((singleFactors.includes("email-authenticator") || secondFactor === "authenticator") && !capabilities.hasAuthenticator) {
    return { ok: false, code: "AUTHENTICATOR_REQUIRED", message: "Add an authenticator app before using one to sign in." };
  }
  const settings = { singleFactors, secondFactor };
  return { ok: true, settings, twoFactorEnabled: secondFactor === "authenticator" };
}

export function disabledFactorMessage(path: string, body: { type?: unknown } | null, factors: AuthFactorSettings): string | null {
  if (path === "/sign-in/email" && !factors.singleFactors.includes("email-password")) {
    return "This account does not use email and password.";
  }
  if (path === "/sign-in/email-otp" && !factors.singleFactors.includes("otp")) {
    return "This account does not use an email code.";
  }
  if (path === "/email-otp/send-verification-otp" && body?.type === "sign-in" && !factors.singleFactors.includes("otp")) {
    return "This account does not use an email code.";
  }
  if (path.startsWith("/callback/") && !factors.singleFactors.includes("provider")) {
    return "This account does not use a provider to sign in.";
  }
  return null;
}

export function passwordSecondStep(factors: AuthFactorSettings): "otp" | "passkey" | null {
  if (factors.secondFactor === "otp" || factors.secondFactor === "passkey") {
    return factors.secondFactor;
  }
  return null;
}

export function passkeySignInAllowed(factors: AuthFactorSettings, pendingPasskey: boolean): boolean {
  return pendingPasskey || factors.singleFactors.includes("passkey");
}
