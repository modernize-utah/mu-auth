ALTER TABLE "user" ADD COLUMN "factorEmailPassword" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user" ADD COLUMN "factorProvider" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user" ADD COLUMN "factorOtp" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user" ADD COLUMN "factorPasskey" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user" ADD COLUMN "factorEmailAuthenticator" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user" ADD COLUMN "secondFactor" TEXT;

UPDATE "user" SET "secondFactor" = 'authenticator' WHERE "twoFactorEnabled" = true;
