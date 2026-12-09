import { passkeyLabel, passkeyProviderName } from "@/lib/passkey-label";

describe("passkey labels", () => {
  it("names a Google passkey from its authenticator id", () => {
    expect(
      passkeyProviderName({
        aaguid: "EA9B8D66-4D01-1D21-3CE4-B6B48CB575D4",
        deviceType: "multiDevice",
        backedUp: true,
      }),
    ).toBe("Google Password Manager");
  });

  it("names a synced passkey with no authenticator id as Apple Passwords", () => {
    expect(
      passkeyProviderName({
        aaguid: "00000000-0000-0000-0000-000000000000",
        deviceType: "multiDevice",
        backedUp: true,
      }),
    ).toBe("Apple Passwords");
    expect(
      passkeyProviderName({
        aaguid: "00000000-0000-0000-0000-000000000000",
        deviceType: "singleDevice",
        backedUp: false,
      }),
    ).toBeNull();
  });

  it("replaces the shared This device name with the provider", () => {
    expect(
      passkeyLabel({
        name: "This device",
        deviceType: "multiDevice",
        backedUp: true,
        aaguid: "00000000-0000-0000-0000-000000000000",
      }),
    ).toBe("Apple Passwords");
    expect(
      passkeyLabel({
        name: "This device",
        deviceType: "multiDevice",
        backedUp: true,
        aaguid: "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4",
      }),
    ).toBe("Google Password Manager");
  });

  it("keeps a name someone chose", () => {
    expect(
      passkeyLabel({
        name: "MacBook",
        deviceType: "multiDevice",
        backedUp: true,
        aaguid: "fbfc3007-154e-4ecc-8c0b-6e020557d7bd",
      }),
    ).toBe("MacBook");
  });
});
