import { getPrisma } from "@/server/db/client";
import { createId, withScope } from "@/server/db/scoped";

jest.mock("@/server/db/client", () => ({ getPrisma: jest.fn() }));

type Extension = {
  query: {
    $allModels: {
      $allOperations: (input: { model: string; operation: string; args: unknown; query: (args: unknown) => Promise<unknown> }) => Promise<unknown>;
    };
  };
};

function fakePrisma() {
  const executeRaw = jest.fn<Promise<number>, unknown[]>(async () => 1);
  let extension: Extension | null = null;
  const tx = { $executeRaw: executeRaw, note: { findMany: jest.fn() } };
  const prisma = {
    $extends: jest.fn((value: Extension) => {
      extension = value;
      return { $transaction: async (run: (client: typeof tx) => Promise<unknown>) => run(tx) };
    }),
  };
  jest.mocked(getPrisma).mockReturnValue(prisma as never);
  return { executeRaw, tx, extension: () => extension };
}

function settingCall(executeRaw: jest.Mock) {
  const [strings, ...values] = executeRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
  return { sql: strings.join("?"), values };
}

describe("createId", () => {
  it("prefixes a random url-safe id", () => {
    const id = createId("note");
    expect(id).toMatch(/^note_[A-Za-z0-9_-]{16}$/);
    expect(createId("note")).not.toBe(id);
  });
});

describe("withScope", () => {
  it.each([
    [{ type: "tenant" as const, tenantId: "tenant_1" }, "app.tenant_id", "tenant_1"],
    [{ type: "user" as const, userId: "user_1" }, "app.user_id", "user_1"],
    [{ type: "slug" as const, slug: "clocked-in" }, "app.tenant_slug", "clocked-in"],
    [{ type: "client" as const, clientId: "muc_a" }, "app.client_id", "muc_a"],
  ])("sets the row-level security setting for %p before running", async (mode, setting, value) => {
    const { executeRaw } = fakePrisma();
    const result = await withScope(mode as never, async () => "done");
    expect(result).toBe("done");
    const { sql, values } = settingCall(executeRaw);
    expect(sql).toContain(`set_config('${setting}'`);
    expect(values).toEqual([value]);
  });

  it("rewrites every query through applyScope", async () => {
    const { extension } = fakePrisma();
    await withScope({ type: "tenant", tenantId: "tenant_1" }, async () => undefined);
    const query = jest.fn(async (args: unknown) => args);
    const scoped = await extension()!.query.$allModels.$allOperations({
      model: "Note",
      operation: "findMany",
      args: { where: { title: "x" } },
      query,
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(scoped)).toContain('"tenantId":"tenant_1"');
    expect(JSON.stringify(scoped)).toContain('"title":"x"');
  });
});
