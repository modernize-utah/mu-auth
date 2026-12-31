-- Public mobile clients, iOS login settings, and deletion webhooks.
ALTER TABLE "tenants" ADD COLUMN "mobile_client_id" TEXT;
ALTER TABLE "tenants" ADD COLUMN "mobile_callbacks" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "tenants" ADD COLUMN "mobile_account_scope" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "tenants" ADD COLUMN "ios_login_mode" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "tenants" ADD COLUMN "hide_social_login" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "tenants" ADD COLUMN "deletion_webhook_url" TEXT;
ALTER TABLE "tenants" ADD COLUMN "deletion_webhook_secret" TEXT;
CREATE UNIQUE INDEX "tenants_mobile_client_id_key" ON "tenants"("mobile_client_id");

CREATE POLICY "tenants_by_mobile_client" ON "tenants"
  FOR SELECT
  USING (
    "mobile_client_id" = current_setting('app.client_id', true)
    AND current_setting('app.client_id', true) <> ''
  );

ALTER TABLE "user" ADD COLUMN "emailRelayDisabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "session" ADD COLUMN "amr" TEXT;
ALTER TABLE "session" ADD COLUMN "authTime" TIMESTAMP(3);

ALTER TABLE "portal_sessions" ADD COLUMN "client_id" TEXT;
ALTER TABLE "portal_sessions" ADD COLUMN "amr" TEXT;
ALTER TABLE "portal_sessions" ADD COLUMN "auth_time" TIMESTAMP(3);
ALTER TABLE "oauth_codes" ADD COLUMN "client_id" TEXT;
ALTER TABLE "oauth_refresh_tokens" ADD COLUMN "client_id" TEXT;
ALTER TABLE "oauth_refresh_tokens" ADD COLUMN "rotated_at" TIMESTAMP(3);

-- Which applications a person has used, so deletion can notify them.
CREATE TABLE "account_grants" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "account_grants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_grants_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "account_grants_tenant_id_user_id_key" ON "account_grants"("tenant_id", "user_id");
CREATE INDEX "account_grants_tenant_id_idx" ON "account_grants"("tenant_id");
CREATE INDEX "account_grants_user_id_idx" ON "account_grants"("user_id");

ALTER TABLE "portal_sessions" NO FORCE ROW LEVEL SECURITY;
INSERT INTO "account_grants" ("id", "tenant_id", "user_id", "created_at")
SELECT 'grant_' || md5("tenant_id" || ':' || "user_id"), "tenant_id", "user_id", MIN("created_at")
FROM "portal_sessions" GROUP BY "tenant_id", "user_id";
ALTER TABLE "portal_sessions" FORCE ROW LEVEL SECURITY;

ALTER TABLE "account_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account_grants" FORCE ROW LEVEL SECURITY;
CREATE POLICY "account_grants_isolation" ON "account_grants"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );
CREATE POLICY "account_grants_for_user" ON "account_grants"
  FOR SELECT
  USING (
    "user_id" = current_setting('app.user_id', true)
    AND current_setting('app.user_id', true) <> ''
  );

-- Identity-level tables. Payloads and private keys are encrypted.
CREATE TABLE "privacy_tasks" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "payload" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "privacy_tasks_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "privacy_tasks_nextAttemptAt_idx" ON "privacy_tasks"("nextAttemptAt");

CREATE TABLE "oauth_signing_keys" (
  "id" TEXT NOT NULL,
  "publicJwk" TEXT NOT NULL,
  "privateKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_signing_keys_pkey" PRIMARY KEY ("id")
);

-- Social provider tokens are not needed after sign-in.
UPDATE "account" SET "accessToken" = NULL, "refreshToken" = NULL, "idToken" = NULL,
  "accessTokenExpiresAt" = NULL, "refreshTokenExpiresAt" = NULL
WHERE "providerId" NOT IN ('credential', 'apple');
