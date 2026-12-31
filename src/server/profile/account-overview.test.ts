import type { AccountAction } from "@/lib/bff-types";
import { performAccountAction, type ManagedIdentity } from "@/server/profile/account-overview";

const me: ManagedIdentity = {
  id: "u", email: "a@b.c", parentUserId: null, allowOauth: false, factorEmailPassword: true, factorPasskey: true, factorOtp: false, factorProvider: true,
  providers: [{ id: "p1", providerId: "apple" }], hasPassword: true, hasPasskey: false, childIds: ["kid"],
};

function setup(overrides: Partial<ManagedIdentity> | null = {}, authTime = new Date()) {
  const store = {
    load: jest.fn().mockResolvedValue(overrides && { ...me, ...overrides }),
    disconnectProvider: jest.fn(),
    disconnectApp: jest.fn(async (_: string, id: string) => id === "app"),
    setPassword: jest.fn(),
    changePassword: jest.fn(),
    deleteIdentity: jest.fn().mockResolvedValue("code"),
  };
  return { store, act: (input: AccountAction) => performAccountAction(store, { userId: "u", authTime }, input) };
}
const stale = new Date(0);

it("disconnects only this person's apps and providers", async () => {
  const { act, store } = setup();
  await expect(act({ action: "disconnect-app", id: "app" })).resolves.toEqual({});
  await expect(act({ action: "disconnect-app", id: "other" })).rejects.toThrow();
  await expect(act({ action: "disconnect-provider", id: "p2" })).rejects.toThrow();
  await act({ action: "disconnect-provider", id: "p1" });
  expect(store.disconnectProvider).toHaveBeenCalledWith("u", "p1");
  await expect(setup({ hasPassword: false }).act({ action: "disconnect-provider", id: "p1" })).rejects.toThrow("another way");
  await expect(setup(null).act({ action: "disconnect-app", id: "app" })).rejects.toThrow();
});

it("sets and changes passwords", async () => {
  const input = { action: "set-password" as const, password: "a-long-password" };
  const existing = setup();
  await existing.act({ ...input, currentPassword: "old" });
  expect(existing.store.changePassword).toHaveBeenCalledWith("u", "old", input.password);
  const fresh = setup({ hasPassword: false });
  await fresh.act(input);
  expect(fresh.store.setPassword).toHaveBeenCalled();
  await expect(setup({ hasPassword: false }, stale).act(input)).rejects.toThrow();
  await expect(setup({ parentUserId: "p" }).act(input)).rejects.toThrow("parent");
});

it("requires a recent sign-in and confirmation to delete", async () => {
  const input = { action: "delete-account" as const, confirm: "DELETE" };
  const { act, store } = setup();
  await expect(setup({}, stale).act(input)).rejects.toThrow();
  await expect(setup({ parentUserId: "p", allowOauth: true }).act(input)).rejects.toThrow("parent");
  await expect(act({ ...input, confirm: "yes" })).rejects.toThrow();
  await expect(act({ ...input, childId: "someone-else" })).rejects.toThrow();
  expect(store.deleteIdentity).not.toHaveBeenCalled();
  await expect(act({ ...input, childId: "kid" })).resolves.toEqual({ confirmationCode: "code", signedOut: false });
  await expect(act(input)).resolves.toEqual({ confirmationCode: "code", signedOut: true });
});
