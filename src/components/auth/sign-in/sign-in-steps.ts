import { SIGN_IN_METHOD_COPY, type SignInMethod } from "@/lib/auth-factors";
import type { Authenticator } from "@/lib/auth-providers";
import type { OwnershipProof } from "@/lib/email-challenge-client";

export type SignInStep =
  | { name: "choose" }
  | { name: "method"; method: SignInMethod }
  | { name: "otp-code"; email: string; match?: number | null; cooldown?: number; round?: number }
  | { name: "reset-email" }
  | { name: "reset-code"; email: string; cooldown: number; round: number }
  | { name: "reset-password" }
  | { name: "ownership"; purpose: "sign-in" | "reset"; proof: OwnershipProof }
  | { name: "totp" }
  | { name: "backup" }
  | { name: "second-otp" }
  | { name: "second-passkey" };

export type SignInAction =
  | { type: "choose"; method: SignInMethod }
  | { type: "start-over" }
  | { type: "code-sent"; email: string }
  | { type: "show"; step: SignInStep }
  | { type: "challenge"; step: "totp" | "second-otp" | "second-passkey" }
  | { type: "toggle-backup" };

const LOCAL_ORDER: SignInMethod[] = ["passkey", "email-password", "otp", "email-authenticator"];

/** Passkeys lead, followed by the method last used on this device. */
export function signInMethods(methods: Authenticator[], lastMethod: Authenticator | null = null): SignInMethod[] {
  const rank = (method: SignInMethod) => (method === "passkey" ? 0 : method === lastMethod ? 1 : 2);
  return LOCAL_ORDER.filter((method) => methods.includes(method)).sort((a, b) => rank(a) - rank(b));
}

export function initialSignInStep(available: SignInMethod[], canSwitch: boolean): SignInStep {
  return !canSwitch && available[0] ? { name: "method", method: available[0] } : { name: "choose" };
}

export function signInReducer(step: SignInStep, action: SignInAction): SignInStep {
  switch (action.type) {
    case "choose":
      return { name: "method", method: action.method };
    case "start-over":
      return { name: "choose" };
    case "code-sent":
      return { name: "otp-code", email: action.email };
    case "show":
      return action.step;
    case "challenge":
      return { name: action.step };
    case "toggle-backup":
      if (step.name === "totp") {
        return { name: "backup" };
      }
      return step.name === "backup" ? { name: "totp" } : step;
  }
}

export function signInCopy(step: SignInStep, title: string, description: string): { heading: string; summary: string } {
  switch (step.name) {
    case "choose":
      return { heading: `Sign in to ${title}`, summary: description };
    case "method":
      return { heading: SIGN_IN_METHOD_COPY[step.method].title, summary: SIGN_IN_METHOD_COPY[step.method].step };
    case "otp-code":
      return {
        heading: "Enter your code",
        summary: `We sent a code to ${step.email}.`,
      };
    case "reset-email":
      return { heading: "Reset your password", summary: "Enter your email. We'll send you a code." };
    case "reset-code":
      return { heading: "Enter your code", summary: `If ${step.email} has a password, we sent it a code.` };
    case "reset-password":
      return { heading: "Choose a new password", summary: "This signs you out everywhere. Any second step stays on." };
    case "ownership":
      return { heading: "Confirm this account", summary: "One more check keeps this account safe." };
    case "totp":
      return { heading: "Enter your authenticator code", summary: "Enter the 6-digit code from your authenticator app." };
    case "backup":
      return { heading: "Enter a backup code", summary: "Enter one of the backup codes you saved." };
    case "second-otp":
      return { heading: "Enter the email code", summary: "Enter the code we emailed after your password." };
    case "second-passkey":
      return { heading: "Confirm with your passkey", summary: "Use the passkey for this account." };
  }
}
