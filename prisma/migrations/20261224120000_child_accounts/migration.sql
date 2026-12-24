-- Child identities belong to a parent user. These columns live on the identity
-- table, which Better Auth reads directly, so row level security stays off.

ALTER TABLE "user" ADD COLUMN "parentUserId" TEXT;
ALTER TABLE "user" ADD COLUMN "allowOauth" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX "user_parentUserId_idx" ON "user"("parentUserId");

ALTER TABLE "user" ADD CONSTRAINT "user_parentUserId_fkey" FOREIGN KEY ("parentUserId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
