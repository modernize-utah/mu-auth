import { createMobileSettingsService, mobileSettingsSchema, type StoredMobileSettings } from "@/server/accounts/mobile-settings";
import { unseal } from "@/server/oauth/seal";

function setup() {
  let stored: StoredMobileSettings = {
    mobileClientId: null,
    mobileCallbacks: [],
    mobileAccountScope: false,
    iosLoginMode: false,
    hideSocialLogin: false,
    deletionWebhookUrl: null,
    deletionWebhookSecret: null,
  };
  const revoked: (string | null)[] = [];
  const service = createMobileSettingsService({
    findManaged: async (userId, accountId) => (userId === "owner" && accountId === "tenant_a" ? { id: accountId, domains: ["example.org"] } : null),
    store: {
      read: async () => stored,
      write: async (_id, next, revoke) => {
        stored = next;
        revoked.push(revoke);
      },
    },
    secret: "test-secret",
  });
  const update = (input: object) => service.update("owner", "tenant_a", mobileSettingsSchema.parse({ enabled: true, ...input }));
  return { service, update, revoked, stored: () => stored };
}

describe("mobile settings", () => {
  it("hides settings from other tenants", async () => {
    const { service } = setup();
    await expect(service.get("stranger", "tenant_a")).rejects.toThrow("Account not found");
    await expect(service.update("stranger", "tenant_a", mobileSettingsSchema.parse({ enabled: true }))).rejects.toThrow("Account not found");
  });

  it("keeps one client id and revokes its sessions when disabled", async () => {
    const { service, update, revoked } = setup();
    const first = await update({ callbacks: ["org.example.app:/cb", "https://app.example.org/cb"] });
    expect(first.mobileClientId).toMatch(/^muc_m_/);
    expect((await update({})).mobileClientId).toBe(first.mobileClientId);
    expect((await service.get("owner", "tenant_a")).mobileClientId).toBe(first.mobileClientId);
    await update({ enabled: false });
    expect(revoked.at(-1)).toBe(first.mobileClientId);
  });

  it("rejects callbacks and webhooks off approved domains", async () => {
    const { update } = setup();
    await expect(update({ callbacks: ["https://evil.test/cb"] })).rejects.toThrow("approved domain");
    for (const webhookUrl of ["nope", "http://example.org/h", "https://evil.test/h", "https://u@example.org/h"]) {
      await expect(update({ webhookUrl })).rejects.toThrow("deletion webhook");
    }
  });

  it("shows the webhook secret only when issued", async () => {
    const { update, stored } = setup();
    const webhookUrl = "https://api.example.org/hook";
    const first = await update({ webhookUrl });
    expect(unseal(stored().deletionWebhookSecret!, "test-secret")).toBe(first.webhookSecret);
    expect((await update({ webhookUrl })).webhookSecret).toBeUndefined();
    const rotated = await update({ webhookUrl, rotateWebhookSecret: true });
    expect(rotated.webhookSecret).toBeDefined();
    expect(rotated.webhookSecret).not.toBe(first.webhookSecret);
    await update({});
    expect(stored().deletionWebhookSecret).toBeNull();
  });
});
