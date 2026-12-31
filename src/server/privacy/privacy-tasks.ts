import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { AppleEvent } from "@/server/auth/apple";

export type DeletionEvent = {
  id: string;
  type: "account.deleted" | "account.disconnected";
  account_id: string;
  sub: string;
  created: number;
};

export type PrivacyTask =
  | { kind: "apple-revoke"; token: string }
  | { kind: "webhook"; url: string; secret: string; event: DeletionEvent }
  | { kind: "blob-delete"; tenantId: string };

export type QueuedTask = { id: string; task: PrivacyTask; attempts: number };

export type TaskQueue = {
  /** Claims due tasks so that concurrent workers skip them. */
  claim(now: Date, leaseUntil: Date): Promise<QueuedTask[]>;
  done(id: string): Promise<void>;
  retry(id: string, attempts: number, nextAttemptAt: Date): Promise<void>;
};

export const MAX_TASK_ATTEMPTS = 12;

export function retryDelayMs(attempts: number) {
  return Math.min(60_000 * 2 ** attempts, 12 * 60 * 60 * 1000);
}

export async function runDueTasks(
  queue: TaskQueue,
  perform: (task: PrivacyTask) => Promise<void>,
  report: (kind: string, outcome: "done" | "retry" | "dropped") => void = () => {},
  now = new Date(),
) {
  const due = await queue.claim(now, new Date(now.getTime() + 5 * 60_000));
  await Promise.all(
    due.map(async ({ id, task, attempts }) => {
      try {
        await perform(task);
        await queue.done(id);
        report(task.kind, "done");
      } catch {
        const next = attempts + 1;
        if (next >= MAX_TASK_ATTEMPTS) {
          await queue.done(id);
          report(task.kind, "dropped");
          return;
        }
        await queue.retry(id, next, new Date(now.getTime() + retryDelayMs(next)));
        report(task.kind, "retry");
      }
    }),
  );
  return due.length;
}

export function webhookSignature(secret: string, body: string, timestamp: number) {
  return `t=${timestamp},v1=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

export function isPublicAddress(address: string): boolean {
  const ip = address.toLowerCase().replace(/^::ffff:/, "");
  if (isIP(ip) === 4) {
    const [a = 0, b = 0] = ip.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168));
  }
  return isIP(ip) === 6 && /^[23]/.test(ip);
}

export async function deliverWebhook(
  task: Extract<PrivacyTask, { kind: "webhook" }>,
  resolve: (host: string) => Promise<string[]>,
  send: typeof fetch = fetch,
) {
  const url = new URL(task.url);
  const addresses = await resolve(url.hostname);
  if (url.protocol !== "https:" || addresses.length === 0 || !addresses.every(isPublicAddress)) {
    throw new Error("Webhook host is not public");
  }
  const body = JSON.stringify(task.event);
  const response = await send(url, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json", "mu-auth-signature": webhookSignature(task.secret, body, Math.floor(Date.now() / 1000)) },
    body,
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    throw new Error(`Webhook failed with ${response.status}`);
  }
}

export type AppleEventStore = {
  findUser(sub: string): Promise<string | null>;
  endAppleSessions(userId: string): Promise<void>;
  forgetApple(userId: string, sub: string, removeConnection: boolean): Promise<void>;
  setRelayDisabled(userId: string, disabled: boolean): Promise<void>;
};

export async function handleAppleEvent(event: AppleEvent, store: AppleEventStore) {
  const userId = await store.findUser(event.sub);
  if (!userId) {
    return;
  }
  if (event.type === "email-disabled" || event.type === "email-enabled") {
    await store.setRelayDisabled(userId, event.type === "email-disabled");
    return;
  }
  await store.endAppleSessions(userId);
  // After consent is revoked the connection stays, without tokens, so the same person can sign in with Apple again.
  await store.forgetApple(userId, event.sub, event.type === "account-deleted");
}
