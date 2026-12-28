-- Personal six-digit pincodes live on the identity table, which Better Auth
-- reads directly, so row level security stays off.

ALTER TABLE "user" ADD COLUMN "pincodeHash" TEXT;
ALTER TABLE "user" ADD COLUMN "pincodeFailedCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "user" ADD COLUMN "pincodeLockedUntil" TIMESTAMP(3);
