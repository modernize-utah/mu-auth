import { SIGN_IN_METHOD_COPY, type SignInMethod } from "@/lib/auth-factors";
import type { Authenticator } from "@/lib/auth-providers";

export type SignInStep =
  | { name: "choose" }
  | { name: "method"; method: SignInMethod }
  | { name: "otp-code"; email: string }
  | { name: "totp" }
  | { name: "backup" }
  | { name: "second-otp" }
  | { name: "second-passkey" };

export type SignInAction =
  | { type: "choose"; method: SignInMethod }
  | { type: "start-over" }
  | { type: "code-sent"; email: string }
  | { type: "challenge"; step: "totp" | "second-otp" | "second-passkey" }
  | { type: "toggle-backup" };

const LOCAL_ORDER: SignInMethod[] = ["email-password", "otp", "passkey", "email-authenticator"];

export function signInMethods(methods: Authenticator[]): SignInMethod[] {
  return LOCAL_ORDER.filter((method) => methods.includes(method));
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
        summary: "Enter the code from your email. Local log delivery prints it in the server console.",
      };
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
