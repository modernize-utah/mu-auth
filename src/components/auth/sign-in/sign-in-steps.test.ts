import { initialSignInStep, signInCopy, signInMethods, signInReducer, type SignInStep } from "@/components/auth/sign-in/sign-in-steps";

describe("sign-in steps", () => {
  it("orders local methods and drops providers", () => {
    expect(signInMethods(["google", "passkey", "email-password", "otp"])).toEqual(["passkey", "email-password", "otp"]);
    expect(signInMethods(["passkey", "email-password", "otp"], "otp")).toEqual(["passkey", "otp", "email-password"]);
  });

  it("opens the only method directly when the person cannot switch", () => {
    expect(initialSignInStep(["otp"], false)).toEqual({ name: "method", method: "otp" });
    expect(initialSignInStep(["otp", "passkey"], true)).toEqual({ name: "choose" });
    expect(initialSignInStep([], false)).toEqual({ name: "choose" });
  });

  it("moves through the email code flow", () => {
    let step: SignInStep = { name: "choose" };
    step = signInReducer(step, { type: "choose", method: "otp" });
    expect(step).toEqual({ name: "method", method: "otp" });
    step = signInReducer(step, { type: "code-sent", email: "a@example.org" });
    expect(step).toEqual({ name: "otp-code", email: "a@example.org" });
    expect(signInReducer(step, { type: "start-over" })).toEqual({ name: "choose" });
  });

  it("toggles between the authenticator and backup code only from those steps", () => {
    const totp = signInReducer({ name: "method", method: "email-password" }, { type: "challenge", step: "totp" });
    expect(totp).toEqual({ name: "totp" });
    const backup = signInReducer(totp, { type: "toggle-backup" });
    expect(backup).toEqual({ name: "backup" });
    expect(signInReducer(backup, { type: "toggle-backup" })).toEqual({ name: "totp" });
    const second = { name: "second-otp" } as const;
    expect(signInReducer(second, { type: "toggle-backup" })).toBe(second);
  });

  it("titles each step", () => {
    expect(signInReducer({ name: "choose" }, { type: "show", step: { name: "reset-email" } })).toEqual({ name: "reset-email" });
    expect(signInCopy({ name: "reset-email" }, "x", "y").heading).toBe("Reset your password");
    expect(signInCopy({ name: "reset-code", email: "a", cooldown: 1, round: 1 }, "x", "y").summary).toContain("a");
    expect(signInCopy({ name: "reset-password" }, "x", "y").heading).toBe("Choose a new password");
    expect(signInCopy({ name: "choose" }, "Clocked In", "Pick a method")).toEqual({ heading: "Sign in to Clocked In", summary: "Pick a method" });
    expect(signInCopy({ name: "backup" }, "x", "y").heading).toBe("Enter a backup code");
    expect(signInCopy({ name: "second-passkey" }, "x", "y").heading).toBe("Confirm with your passkey");
  });
});
