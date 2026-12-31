import "server-only";
import { lookup } from "node:dns/promises";
import { metric } from "@vercel/functions";
import { symmetricDecrypt } from "better-auth/crypto";
import { after } from "next/server";
import { revokeAppleToken } from "@/server/auth/apple";
import { getPrisma, hasDatabase } from "@/server/db/client";
import { createId, withScope } from "@/server/db/scoped";
import { deleteTenantBlobs } from "@/server/files/blob-store";
import { seal, unseal } from "@/server/oauth/seal";
import { deliverWebhook, runDueTasks, type DeletionEvent, type PrivacyTask, type QueuedTask } from "@/server/privacy/privacy-tasks";

const secret = () => process.env.BETTER_AUTH_SECRET ?? "";
const throttle = globalThis as unknown as { privacyTasksRanAt?: number };

/** Apple tokens written before encryption was enabled are stored as they came. */
export async function readStoredAppleToken(stored: string) {
  const encrypted = stored.startsWith("$ba$") || (stored.length % 2 === 0 && /^[0-9a-f]+$/i.test(stored));
  return encrypted ? symmetricDecrypt({ key: secret(), data: stored }) : stored;
}

export async function appleRevocationTasks(userId: string, accountRowId?: string): Promise<PrivacyTask[]> {
  const rows = await getPrisma().account.findMany({
    where: { userId, providerId: "apple", refreshToken: { not: null }, ...(accountRowId ? { id: accountRowId } : {}) },
    select: { refreshToken: true },
  });
  const tasks: PrivacyTask[] = [];
  for (const row of rows) {
    const token = await readStoredAppleToken(row.refreshToken ?? "").catch(() => "");
    if (token) {
      tasks.push({ kind: "apple-revoke", token });
    }
  }
  return tasks;
}

export async function webhookTasks(tenantId: string, userId: string, type: DeletionEvent["type"]): Promise<PrivacyTask[]> {
  const tenant = await withScope({ type: "tenant", tenantId }, (db) => db.tenant.findFirst());
  if (!tenant?.deletionWebhookUrl || !tenant.deletionWebhookSecret) {
    return [];
  }
  let signingSecret: string;
  try {
    signingSecret = unseal(tenant.deletionWebhookSecret, secret());
  } catch {
    metric("privacy.task", 1, { kind: "webhook", outcome: "dropped" });
    return [];
  }
  return [
    {
      kind: "webhook",
      url: tenant.deletionWebhookUrl,
      secret: signingSecret,
      event: { id: createId("evt"), type, account_id: tenantId, sub: userId, created: Math.floor(Date.now() / 1000) },
    },
  ];
}

function perform(task: PrivacyTask) {
  if (task.kind === "apple-revoke") return revokeAppleToken(task.token);
  if (task.kind === "blob-delete") return deleteTenantBlobs(task.tenantId);
  return deliverWebhook(task, async (host) => (await lookup(host, { all: true })).map((entry) => entry.address));
}

export async function runPrivacyTasks() {
  const prisma = getPrisma();
  await runDueTasks(
    {
      async claim(now, leaseUntil) {
        const rows = await prisma.privacyTask.findMany({ where: { nextAttemptAt: { lte: now } }, orderBy: { nextAttemptAt: "asc" }, take: 20 });
        const claimed: QueuedTask[] = [];
        for (const row of rows) {
          const lease = await prisma.privacyTask.updateMany({ where: { id: row.id, nextAttemptAt: row.nextAttemptAt }, data: { nextAttemptAt: leaseUntil } });
          if (lease.count === 1) {
            claimed.push({ id: row.id, attempts: row.attempts, task: JSON.parse(unseal(row.payload, secret())) as PrivacyTask });
          }
        }
        return claimed;
      },
      async done(id) {
        await prisma.privacyTask.deleteMany({ where: { id } });
      },
      async retry(id, attempts, nextAttemptAt) {
        await prisma.privacyTask.updateMany({ where: { id }, data: { attempts, nextAttemptAt } });
      },
    },
    perform,
    (kind, outcome) => metric("privacy.task", 1, { kind, outcome }),
  );
}

/** Runs due tasks after the response is sent. */
export function runPrivacyTasksSoon(force = false) {
  const now = Date.now();
  if (!hasDatabase() || (!force && now - (throttle.privacyTasksRanAt ?? 0) < 60_000)) {
    return;
  }
  throttle.privacyTasksRanAt = now;
  const run = () => runPrivacyTasks().catch(() => metric("privacy.task", 1, { kind: "queue", outcome: "error" }));
  try {
    after(run);
  } catch {
    void run();
  }
}

export async function enqueuePrivacyTasks(tasks: PrivacyTask[]) {
  if (tasks.length === 0) {
    return;
  }
  await getPrisma().privacyTask.createMany({
    data: tasks.map((task) => ({ id: createId("task"), kind: task.kind, payload: seal(JSON.stringify(task), secret()) })),
  });
}
