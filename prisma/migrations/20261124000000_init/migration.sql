-- Initial multi-tenant schema.
-- Row level security is forced so the table owner is also filtered.
-- Every request sets one of app.tenant_id, app.user_id, app.tenant_slug, or app.api_key_hash
-- inside a transaction before it touches a row.

CREATE TABLE "tenants" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "brand_primary" TEXT NOT NULL DEFAULT '#18181b',
  "brand_primary_foreground" TEXT NOT NULL DEFAULT '#fafafa',
  "logo_url" TEXT,
  "radius" TEXT NOT NULL DEFAULT '0.625rem',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

CREATE TABLE "memberships" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'member',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "memberships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "memberships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "memberships_tenant_id_user_id_key" ON "memberships"("tenant_id", "user_id");
CREATE INDEX "memberships_tenant_id_idx" ON "memberships"("tenant_id");
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");

CREATE TABLE "api_keys" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "prefix" TEXT NOT NULL,
  "hash" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  "last_used_at" TIMESTAMP(3),
  CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "api_keys_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "api_keys_hash_key" ON "api_keys"("hash");
CREATE INDEX "api_keys_tenant_id_idx" ON "api_keys"("tenant_id");

CREATE TABLE "notes" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL DEFAULT '',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "notes_tenant_id_created_at_idx" ON "notes"("tenant_id", "created_at");

CREATE TABLE "file_assets" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "pathname" TEXT NOT NULL,
  "content_type" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "file_assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "file_assets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "file_assets_tenant_id_pathname_key" ON "file_assets"("tenant_id", "pathname");
CREATE INDEX "file_assets_tenant_id_idx" ON "file_assets"("tenant_id");

ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenants" FORCE ROW LEVEL SECURITY;
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;
ALTER TABLE "api_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_keys" FORCE ROW LEVEL SECURITY;
ALTER TABLE "notes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notes" FORCE ROW LEVEL SECURITY;
ALTER TABLE "file_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "file_assets" FORCE ROW LEVEL SECURITY;

CREATE POLICY "tenants_isolation" ON "tenants"
  FOR ALL
  USING (
    "id" = current_setting('app.tenant_id', true)
    OR (
      "slug" = current_setting('app.tenant_slug', true)
      AND current_setting('app.tenant_slug', true) <> ''
    )
  )
  WITH CHECK ("id" = current_setting('app.tenant_id', true));

CREATE POLICY "memberships_isolation" ON "memberships"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "memberships_for_user" ON "memberships"
  FOR SELECT
  USING (
    "user_id" = current_setting('app.user_id', true)
    AND current_setting('app.user_id', true) <> ''
  );

CREATE POLICY "api_keys_isolation" ON "api_keys"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "api_keys_lookup" ON "api_keys"
  FOR SELECT
  USING (
    "hash" = current_setting('app.api_key_hash', true)
    AND current_setting('app.api_key_hash', true) <> ''
    AND "revoked_at" IS NULL
  );

CREATE POLICY "notes_isolation" ON "notes"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );

CREATE POLICY "file_assets_isolation" ON "file_assets"
  FOR ALL
  USING (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  )
  WITH CHECK (
    "tenant_id" = current_setting('app.tenant_id', true)
    AND current_setting('app.tenant_id', true) <> ''
  );
