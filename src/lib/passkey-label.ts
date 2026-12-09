const providers: Record<string, string> = {
  "fbfc3007-154e-4ecc-8c0b-6e020557d7bd": "Apple Passwords",
  "dd4ec289-e01d-41c9-bb89-70fa845d4bf2": "iCloud Keychain",
  "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4": "Google Password Manager",
  "adce0002-35bc-c60a-648b-0b25f1f05503": "Chrome on Mac",
};

const genericNames = new Set(["this device", "security key", "passkey"]);
const unspecifiedAuthenticator = "00000000-0000-0000-0000-000000000000";

type PasskeyIdentity = {
  name?: string | null;
  deviceType?: string | null;
  aaguid?: string | null;
  backedUp?: boolean | null;
};

export function passkeyProviderName(passkey: PasskeyIdentity) {
  const id = passkey.aaguid?.trim().toLowerCase();
  if (!id) {
    return null;
  }
  const known = providers[id];
  if (known) {
    return known;
  }
  // Apple Passwords omits its authenticator id when the site does not request attestation.
  // A synced passkey with that blank id is Apple. A security key is not backed up.
  if (id === unspecifiedAuthenticator && passkey.backedUp && passkey.deviceType === "multiDevice") {
    return "Apple Passwords";
  }
  return null;
}

export function passkeyLabel(passkey: PasskeyIdentity & { deviceType: string }) {
  const provider = passkeyProviderName(passkey);
  const name = passkey.name?.trim() ?? "";
  if (provider && (!name || genericNames.has(name.toLowerCase()))) {
    return provider;
  }
  if (name) {
    return name;
  }
  if (provider) {
    return provider;
  }
  if (passkey.deviceType === "singleDevice") {
    return "This device";
  }
  return "Passkey";
}
