import "server-only";
import type { AttemptStore } from "@/server/auth/attempts";
import type { ChallengeStore } from "@/server/auth/email-challenge";
import { getPrisma } from "@/server/db/client";
import { createId } from "@/server/db/scoped";
import { sha256 } from "@/server/oauth/hash";

const limitKey = (key: string) => `mu:${sha256(key)}`;

export const attemptStore: AttemptStore = {
  async hit(key, windowMs, now) {
    // These rows keep the end of the window in lastRequest, which also keeps Better Auth from pruning them early.
    const rows = await getPrisma().$queryRaw<Array<{ count: number }>>`
      INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
      VALUES (${createId("rl")}, ${limitKey(key)}, 1, ${BigInt(now + windowMs)})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "rateLimit"."lastRequest" <= ${BigInt(now)} THEN 1 ELSE "rateLimit"."count" + 1 END,
        "lastRequest" = CASE WHEN "rateLimit"."lastRequest" <= ${BigInt(now)} THEN ${BigInt(now + windowMs)} ELSE "rateLimit"."lastRequest" END
      RETURNING "count"`;
    return Number(rows[0]?.count ?? 1);
  },
  async reset(key) {
    await getPrisma().rateLimit.deleteMany({ where: { key: limitKey(key) } });
  },
};

export const challengeStore: ChallengeStore = {
  async create(id, value, expiresAt) {
    const prisma = getPrisma();
    await prisma.verification.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await prisma.verification.create({ data: { id: createId("ver"), identifier: id, value, expiresAt } });
  },
  async read(id) {
    const row = await getPrisma().verification.findFirst({ where: { identifier: id, expiresAt: { gt: new Date() } } });
    return row?.value ?? null;
  },
  async swap(id, previous, next) {
    const result = await getPrisma().verification.updateMany({ where: { identifier: id, value: previous }, data: { value: next } });
    return result.count === 1;
  },
  async remove(id, previous) {
    const result = await getPrisma().verification.deleteMany({ where: { identifier: id, value: previous } });
    return result.count === 1;
  },
};
