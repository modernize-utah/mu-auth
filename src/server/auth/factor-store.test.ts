import { factorsNeedSync } from "@/lib/auth-factors";
import { reconcileFactorSettings, saveFactorSettings } from "@/server/auth/factor-store";
import { getPrisma } from "@/server/db/client";

jest.mock("@/server/db/client", () => ({ getPrisma: jest.fn() }));

type Flags = {
  factorEmailPassword: boolean;
  factorProvider: boolean;
  factorOtp: boolean;
  factorPasskey: boolean;
  factorEmailAuthenticator: boolean;
  secondFactor: string | null;
  twoFactorEnabled: boolean;
};

const baseFlags: Flags = {
  factorEmailPassword: true,
  factorProvider: false,
  factorOtp: false,
  factorPasskey: false,
  factorEmailAuthenticator: false,
  secondFactor: null,
  twoFactorEnabled: false,
};

function fakePrisma(flags: Flags | null, capabilities: { password?: boolean; authenticator?: boolean; passkey?: boolean }) {
  const prisma = {
    user: { findFirst: jest.fn(async () => flags), update: jest.fn(async () => ({})) },
    account: { findFirst: jest.fn(async () => (capabilities.password ? { id: "acc" } : null)) },
    twoFactor: { findFirst: jest.fn(async () => (capabilities.authenticator ? { id: "tf" } : null)) },
    passkey: { findFirst: jest.fn(async () => (capabilities.passkey ? { id: "pk" } : null)) },
  };
  jest.mocked(getPrisma).mockReturnValue(prisma as never);
  return prisma;
}

describe("factorsNeedSync", () => {
  const settings = { singleFactors: ["email-password" as const], secondFactor: "authenticator" as const };

  it("is false when nothing changed", () => {
    expect(factorsNeedSync(settings, settings, true)).toBe(false);
  });

  it("is true when a factor was dropped", () => {
    expect(factorsNeedSync(settings, { ...settings, secondFactor: null }, true)).toBe(true);
    expect(factorsNeedSync({ singleFactors: ["otp", "passkey"], secondFactor: null }, { singleFactors: ["otp"], secondFactor: null }, false)).toBe(true);
  });

  it("is true when the two-factor flag is on without an authenticator second step", () => {
    const otpOnly = { singleFactors: ["email-password" as const], secondFactor: "otp" as const };
    expect(factorsNeedSync(otpOnly, otpOnly, true)).toBe(true);
  });
});

describe("reconcileFactorSettings", () => {
  it("does nothing for an unknown user", async () => {
    const prisma = fakePrisma(null, {});
    await reconcileFactorSettings("user_1");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("leaves settings alone when every factor is still usable", async () => {
    const prisma = fakePrisma({ ...baseFlags, factorPasskey: true }, { password: true, passkey: true });
    await reconcileFactorSettings("user_1");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("drops the passkey factor after the last passkey is removed", async () => {
    const prisma = fakePrisma({ ...baseFlags, factorPasskey: true, secondFactor: "passkey" }, { password: true });
    await reconcileFactorSettings("user_1");
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user_1" },
      data: expect.objectContaining({ factorEmailPassword: true, factorPasskey: false, secondFactor: null, twoFactorEnabled: false }),
    });
  });

  it("falls back to email codes when no factor is left", async () => {
    const prisma = fakePrisma({ ...baseFlags, factorEmailPassword: false, factorEmailAuthenticator: true }, {});
    await reconcileFactorSettings("user_1");
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ factorOtp: true, factorEmailAuthenticator: false }) }),
    );
  });
});

describe("saveFactorSettings", () => {
  it("refuses a factor the person has not set up", async () => {
    const prisma = fakePrisma(baseFlags, { password: true });
    const result = await saveFactorSettings("user_1", { singleFactors: ["email-password"], secondFactor: "authenticator" });
    expect(result.ok).toBe(false);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("stores flags and turns on two-factor for an authenticator second step", async () => {
    const prisma = fakePrisma(baseFlags, { password: true, authenticator: true });
    const result = await saveFactorSettings("user_1", { singleFactors: ["email-password"], secondFactor: "authenticator" });
    expect(result.ok).toBe(true);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ secondFactor: "authenticator", twoFactorEnabled: true }) }),
    );
  });
});
