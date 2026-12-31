import { createHmac } from "node:crypto";
import { deliverWebhook, handleAppleEvent, isPublicAddress, MAX_TASK_ATTEMPTS, retryDelayMs, runDueTasks, webhookSignature, type PrivacyTask } from "@/server/privacy/privacy-tasks";

const task: PrivacyTask = { kind: "apple-revoke", token: "t" };
const hook = { kind: "webhook" as const, url: "https://hooks.example.org/x", secret: "s", event: { id: "e", type: "account.deleted" as const, account_id: "a", sub: "u", created: 1 } };

it("retries failed tasks and drops exhausted ones", async () => {
  const now = new Date(0);
  const queue = { claim: jest.fn(), done: jest.fn(), retry: jest.fn() };
  const report = jest.fn();
  queue.claim.mockResolvedValue([{ id: "1", task, attempts: 0 }]);
  expect(await runDueTasks(queue, async () => undefined)).toBe(1);
  const failing = async () => Promise.reject(new Error("down"));
  await runDueTasks(queue, failing, report, now);
  expect(queue.retry).toHaveBeenCalledWith("1", 1, new Date(retryDelayMs(1)));
  queue.claim.mockResolvedValue([{ id: "2", task, attempts: MAX_TASK_ATTEMPTS - 1 }]);
  await runDueTasks(queue, failing, report, now);
  expect(report).toHaveBeenCalledWith("apple-revoke", "dropped");
});

it("signs webhooks and refuses private hosts", async () => {
  expect(webhookSignature("s", "b", 5)).toBe(`t=5,v1=${createHmac("sha256", "s").update("5.b").digest("hex")}`);
  for (const ip of ["127.0.0.1", "10.0.0.1", "169.254.169.254", "172.16.0.1", "192.168.1.1", "100.64.0.1", "::1", "::ffff:10.0.0.1", "fd00::1"]) {
    expect(isPublicAddress(ip)).toBe(false);
  }
  expect(isPublicAddress("2606:4700::1")).toBe(true);
  const send = jest.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, status: 500 });
  const open = async () => ["93.184.216.34"];
  await deliverWebhook(hook, open, send);
  expect(send.mock.calls[0][1].headers["mu-auth-signature"]).toMatch(/^t=\d+,v1=/);
  await expect(deliverWebhook(hook, open, send)).rejects.toThrow("500");
  await expect(deliverWebhook(hook, async () => ["10.0.0.1"], send)).rejects.toThrow("not public");
});

it("handles Apple events", async () => {
  const store = { findUser: jest.fn().mockResolvedValue("u"), endAppleSessions: jest.fn(), forgetApple: jest.fn(), setRelayDisabled: jest.fn() };
  await handleAppleEvent({ type: "email-disabled", sub: "s" }, store);
  expect(store.setRelayDisabled).toHaveBeenCalledWith("u", true);
  await handleAppleEvent({ type: "consent-revoked", sub: "s" }, store);
  expect(store.endAppleSessions).toHaveBeenCalledWith("u");
  expect(store.forgetApple).toHaveBeenCalledWith("u", "s", false);
  await handleAppleEvent({ type: "account-deleted", sub: "s" }, store);
  expect(store.forgetApple).toHaveBeenCalledWith("u", "s", true);
  store.findUser.mockResolvedValue(null);
  await handleAppleEvent({ type: "consent-revoked", sub: "s" }, store);
  expect(store.endAppleSessions).toHaveBeenCalledTimes(2);
});
