import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { TENANT_TABLES } from "@/server/tenancy/tables";

const migrations = path.join(process.cwd(), "prisma/migrations");
const sql = readdirSync(migrations)
  .sort()
  .filter((entry) => entry !== "migration_lock.toml")
  .map((entry) => readFileSync(path.join(migrations, entry, "migration.sql"), "utf8"))
  .join("\n");

describe("row level security migration", () => {
  it.each(TENANT_TABLES)("forces row level security on %s", (table) => {
    expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
    expect(sql).toContain(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY`);
  });

  it("allows API key lookup only by hash", () => {
    expect(sql).toContain('CREATE POLICY "api_keys_lookup"');
    expect(sql).toContain("app.api_key_hash");
  });

  it("allows public brand lookup only by slug", () => {
    expect(sql).toContain("app.tenant_slug");
  });

  it("lets a user read their own memberships and does not mention an external organization id", () => {
    expect(sql).toContain('CREATE POLICY "memberships_for_user"');
    expect(sql).toContain("app.user_id");
    expect(sql).not.toContain("clerk");
  });
});
