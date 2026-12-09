import { changeFactors, disabledFactorMessage, normalizeFactors, passkeySignInAllowed, passwordSecondStep, settingsFromFlags } from "@/lib/auth-factors";

const ready = { hasPassword: true, hasAuthenticator: true, hasPasskey: true };

describe("auth factors", () => {
  it("reads stored flags into the methods a person turned on", () => {
    expect(
      settingsFromFlags({
        factorEmailPassword: true,
        factorProvider: false,
        factorOtp: true,
        factorPasskey: false,
        factorEmailAuthenticator: true,
        secondFactor: "otp",
      }),
    ).toEqual({
      singleFactors: ["email-password", "otp", "email-authenticator"],
      secondFactor: "otp",
    });
  });

  it("requires one single-factor method and the credential that method uses", () => {
    expect(changeFactors({ singleFactors: [], secondFactor: null }, ready)).toMatchObject({
      ok: false,
      code: "LAST_FACTOR",
    });
    expect(changeFactors({ singleFactors: ["email-password"], secondFactor: null }, { ...ready, hasPassword: false })).toMatchObject({
      code: "PASSWORD_REQUIRED",
    });
    expect(changeFactors({ singleFactors: ["passkey"], secondFactor: null }, { ...ready, hasPasskey: false })).toMatchObject({
      code: "PASSKEY_REQUIRED",
    });
    expect(
      changeFactors({ singleFactors: ["email-authenticator"], secondFactor: "authenticator" }, { ...ready, hasAuthenticator: false }),
    ).toMatchObject({ code: "AUTHENTICATOR_REQUIRED" });
  });

  it("turns on authenticator two-factor only when that is the second step after a password", () => {
    expect(changeFactors({ singleFactors: ["email-password", "otp"], secondFactor: "authenticator" }, ready)).toEqual({
      ok: true,
      settings: { singleFactors: ["email-password", "otp"], secondFactor: "authenticator" },
      twoFactorEnabled: true,
    });
    expect(changeFactors({ singleFactors: ["otp"], secondFactor: "authenticator" }, ready)).toEqual({
      ok: true,
      settings: { singleFactors: ["otp"], secondFactor: null },
      twoFactorEnabled: false,
    });
  });

  it("drops methods the account cannot use yet", () => {
    expect(
      normalizeFactors(
        { singleFactors: ["email-password", "provider", "otp", "passkey"], secondFactor: "passkey" },
        { hasPassword: true, hasAuthenticator: false, hasPasskey: false },
      ),
    ).toEqual({
      singleFactors: ["email-password", "provider", "otp"],
      secondFactor: null,
    });
  });

  it("blocks a sign-in path the account has turned off", () => {
    const factors = { singleFactors: ["otp" as const], secondFactor: null };
    expect(disabledFactorMessage("/sign-in/email", null, factors)).toBe("This account does not use email and password.");
    expect(disabledFactorMessage("/email-otp/send-verification-otp", { type: "sign-in" }, { singleFactors: ["email-password"], secondFactor: null })).toBe(
      "This account does not use an email code.",
    );
    expect(disabledFactorMessage("/callback/google", null, factors)).toBe("This account does not use a provider to sign in.");
    expect(passwordSecondStep({ singleFactors: ["email-password"], secondFactor: "passkey" })).toBe("passkey");
    expect(passwordSecondStep({ singleFactors: ["email-password"], secondFactor: "authenticator" })).toBeNull();
    expect(passkeySignInAllowed({ singleFactors: ["email-password"], secondFactor: "passkey" }, false)).toBe(false);
    expect(passkeySignInAllowed({ singleFactors: ["email-password"], secondFactor: "passkey" }, true)).toBe(true);
  });
});
