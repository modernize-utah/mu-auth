import { actorFromSessionClaims } from "@/server/auth/session-actor";

describe("session actors", () => {
  it("requires a signed-in user and a tenant", async () => {
    await expect(
      actorFromSessionClaims({ userId: null, tenantId: null }, async () => true),
    ).resolves.toMatchObject({ status: 401 });
    await expect(
      actorFromSessionClaims({ userId: "user_1", tenantId: null }, async () => true),
    ).resolves.toMatchObject({ status: 409 });
  });

  it("returns the tenant when the membership is still active", async () => {
    const result = await actorFromSessionClaims(
      { userId: "user_1", tenantId: "tenant_acme" },
      async (userId, tenantId) => userId === "user_1" && tenantId === "tenant_acme",
    );
    expect(result).toEqual({
      ok: true,
      actor: { tenantId: "tenant_acme", userId: "user_1", method: "session" },
    });
  });
});
