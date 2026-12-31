import { AUTHENTICATOR_LABELS } from "@/lib/auth-providers";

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

export type SignInMethod = Exclude<SingleFactor, "provider">;

export type SignUpMethod = "password" | "password-mfa" | "code" | "device" | "key" | "authenticator";

type StepCopy = { title: string; detail: string; step: string };

export const SINGLE_FACTOR_COPY: Record<SingleFactor, { label: string; detail: string }> = {
  "email-password": { label: AUTHENTICATOR_LABELS["email-password"], detail: "Sign in with the password for this account." },
  provider: { label: "A connected provider", detail: "Google, Apple, GitHub, and the other providers linked here." },
  otp: { label: AUTHENTICATOR_LABELS.otp, detail: "We email a code. No password." },
  passkey: { label: AUTHENTICATOR_LABELS.passkey, detail: "This device or a security key." },
  "email-authenticator": {
    label: AUTHENTICATOR_LABELS["email-authenticator"],
    detail: "Your email and a code from an authenticator app. No password.",
  },
};

export const SECOND_FACTOR_COPY: Record<SecondFactor, string> = {
  authenticator: "Authenticator app",
  otp: AUTHENTICATOR_LABELS.otp,
  passkey: AUTHENTICATOR_LABELS.passkey,
};

export const SIGN_IN_METHOD_COPY: Record<SignInMethod, StepCopy> = {
  "email-password": {
    title: "Use email and password",
    detail: "Type the email and password for this account.",
    step: "Enter the email and password for your account.",
  },
  otp: {
    title: "Email me a code",
    detail: "We'll email you a code and a link.",
    step: "Enter your email. We'll email you a code and a link.",
  },
  passkey: {
    title: "Use a passkey",
    detail: "This device or a security key you already set up.",
    step: "Your browser will ask for a passkey on this device or a security key.",
  },
  "email-authenticator": {
    title: "Use an authenticator app",
    detail: "Email and a code from an app.",
    step: "Enter your email and the 6-digit code from your authenticator app.",
  },
};

export const SIGN_UP_METHOD_COPY: Record<SignUpMethod, StepCopy> = {
  password: {
    title: "Use email and password",
    detail: "Create a password you can type next time.",
    step: "Enter your name, email, and a password. A password must be 12 to 128 characters.",
  },
  "password-mfa": {
    title: "Use a password and a second step",
    detail: "Your password plus a code from an authenticator app.",
    step: "Enter your name, email, and a password. You will add an authenticator app next.",
  },
  code: {
    title: "Email me a code",
    detail: "We'll email you a code. No password.",
    step: "Enter your name and email. We'll email you a code.",
  },
  device: {
    title: "Use this device",
    detail: "Face ID, Touch ID, Windows Hello, or this device's PIN.",
    step: "Enter your name and email. This device will ask for a biometric check or PIN.",
  },
  key: {
    title: "Use a security key",
    detail: "A hardware key you plug in or tap.",
    step: "Enter your name and email. Have your security key ready.",
  },
  authenticator: {
    title: "Use an authenticator app",
    detail: "Create a password and scan a QR code. Either one can sign you in.",
    step: "Enter your name, email, and a password. The next screen adds an authenticator app you can use with your email.",
  },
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

export function factorsNeedSync(stored: AuthFactorSettings, normalized: AuthFactorSettings, twoFactorEnabled: boolean): boolean {
  return (
    stored.secondFactor !== normalized.secondFactor ||
    stored.singleFactors.join() !== normalized.singleFactors.join() ||
    (twoFactorEnabled && normalized.secondFactor !== "authenticator")
  );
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
