-- Accounts are the tenant rows. These columns and child tables configure
-- the authentication portal for one application: branding, providers,
-- approved domains, callback URLs, an email allowlist, and OAuth 2.1 grants.
-- Sessions issued to an application are separate from sessions for any other account.

ALTER TABLE "tenants" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';
ALTER TABLE "tenants" ADD COLUMN "client_id" TEXT;
ALTER TABLE "tenants" ADD COLUMN "client_secret_hash" TEXT;

UPDATE "tenants" SET "client_id" = "id" WHERE "client_id" IS NULL;

ALTER TABLE "tenants" ALTER COLUMN "client_id" SET NOT NULL;
CREATE UNIQUE INDEX "tenants_client_id_key" ON "tenants"("client_id");

ALTER TABLE "user" ADD COLUMN "username" TEXT;
ALTER TABLE "user" ADD COLUMN "displayUsername" TEXT;
CREATE UNIQUE INDEX "user_username_key" ON "user"("username");

ALTER TABLE "session" ADD COLUMN "authenticator" TEXT;

CREATE TABLE "account_providers" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "account_providers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_providers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "account_providers_tenant_id_provider_key" ON "account_providers"("tenant_id", "provider");
CREATE INDEX "account_providers_tenant_id_idx" ON "account_providers"("tenant_id");

CREATE TABLE "account_domains" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "domain" TEXT NOT NULL,
  CONSTRAINT "account_domains_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_domains_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "account_domains_tenant_id_domain_key" ON "account_domains"("tenant_id", "domain");
CREATE INDEX "account_domains_tenant_id_idx" ON "account_domains"("tenant_id");

CREATE TABLE "account_callbacks" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  CONSTRAINT "account_callbacks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_callbacks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "account_callbacks_tenant_id_url_key" ON "account_callbacks"("tenant_id", "url");
CREATE INDEX "account_callbacks_tenant_id_idx" ON "account_callbacks"("tenant_id");

CREATE TABLE "account_allowlist" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  CONSTRAINT "account_allowlist_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_allowlist_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "account_allowlist_tenant_id_email_key" ON "account_allowlist"("tenant_id", "email");
CREATE INDEX "account_allowlist_tenant_id_idx" ON "account_allowlist"("tenant_id");

CREATE TABLE "portal_sessions" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "authenticator" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "ip_address" TEXT,
  "user_agent" TEXT,
  CONSTRAINT "portal_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "portal_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "portal_sessions_tenant_id_idx" ON "portal_sessions"("tenant_id");
CREATE INDEX "portal_sessions_user_id_idx" ON "portal_sessions"("user_id");

CREATE TABLE "oauth_codes" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "authenticator" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "redirect_uri" TEXT NOT NULL,
  "code_challenge" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "nonce" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  CONSTRAINT "oauth_codes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "oauth_codes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "oauth_codes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "portal_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "oauth_codes_code_hash_key" ON "oauth_codes"("code_hash");
CREATE INDEX "oauth_codes_tenant_id_idx" ON "oauth_codes"("tenant_id");

CREATE TABLE "oauth_refresh_tokens" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "authenticator" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "family_id" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "nonce" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  CONSTRAINT "oauth_refresh_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "oauth_refresh_tokens_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "oauth_refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "portal_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "oauth_refresh_tokens_token_hash_key" ON "oauth_refresh_tokens"("token_hash");
CREATE INDEX "oauth_refresh_tokens_tenant_id_idx" ON "oauth_refresh_tokens"("tenant_id");
CREATE INDEX "oauth_refresh_tokens_family_id_idx" ON "oauth_refresh_tokens"("family_id");

ALTER TABLE "account_providers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account_providers" FORCE ROW LEVEL SECURITY;
ALTER TABLE "account_domains" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account_domains" FORCE ROW LEVEL SECURITY;
ALTER TABLE "account_callbacks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account_callbacks" FORCE ROW LEVEL SECURITY;
ALTER TABLE "account_allowlist" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account_allowlist" FORCE ROW LEVEL SECURITY;
ALTER TABLE "portal_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "portal_sessions" FORCE ROW LEVEL SECURITY;
ALTER TABLE "oauth_codes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "oauth_codes" FORCE ROW LEVEL SECURITY;
ALTER TABLE "oauth_refresh_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "oauth_refresh_tokens" FORCE ROW LEVEL SECURITY;

CREATE POLICY "tenants_by_client" ON "tenants"
  FOR SELECT
  USING (
    "client_id" = current_setting('app.client_id', true)
    AND current_setting('app.client_id', true) <> ''
  );

CREATE POLICY "account_providers_isolation" ON "account_providers"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "account_domains_isolation" ON "account_domains"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "account_callbacks_isolation" ON "account_callbacks"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "account_allowlist_isolation" ON "account_allowlist"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "portal_sessions_isolation" ON "portal_sessions"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "portal_sessions_for_user" ON "portal_sessions"
  FOR SELECT
  USING (
    "user_id" = current_setting('app.user_id', true)
    AND current_setting('app.user_id', true) <> ''
  );

CREATE POLICY "portal_sessions_revoke_for_user" ON "portal_sessions"
  FOR UPDATE
  USING (
    "user_id" = current_setting('app.user_id', true)
    AND current_setting('app.user_id', true) <> ''
  )
  WITH CHECK (
    "user_id" = current_setting('app.user_id', true)
    AND current_setting('app.user_id', true) <> ''
  );

CREATE POLICY "oauth_codes_isolation" ON "oauth_codes"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "oauth_codes_lookup" ON "oauth_codes"
  FOR SELECT
  USING (
    "code_hash" = current_setting('app.oauth_code_hash', true)
    AND current_setting('app.oauth_code_hash', true) <> ''
    AND "consumed_at" IS NULL
  );

CREATE POLICY "oauth_refresh_tokens_isolation" ON "oauth_refresh_tokens"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "oauth_refresh_lookup" ON "oauth_refresh_tokens"
  FOR SELECT
  USING (
    "token_hash" = current_setting('app.oauth_refresh_hash', true)
    AND current_setting('app.oauth_refresh_hash', true) <> ''
  );
