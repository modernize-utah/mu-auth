-- Sign-in methods are portal-wide. Accounts no longer store which methods they allow.

DROP POLICY IF EXISTS "account_providers_isolation" ON "account_providers";
DROP TABLE IF EXISTS "account_providers";
