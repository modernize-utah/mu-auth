import { safeInternalPath } from "@/lib/return-to";

describe("safeInternalPath", () => {
  it.each(["/app", "/app/accounts/a1", "/oauth/authorize?client_id=muc_a&state=x"])("accepts %s", (path) => {
    expect(safeInternalPath(path)).toBe(path);
  });

  it.each([
    null,
    "",
    "https://evil.example/app",
    "//evil.example/app",
    "/\\evil.example",
    "/app\nSet-Cookie: x",
    "/application",
    "/sign-in",
    "app",
  ])("rejects %p", (path) => {
    expect(safeInternalPath(path)).toBeNull();
  });
});
