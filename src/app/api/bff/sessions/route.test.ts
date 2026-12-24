import { GET, POST } from "@/app/api/bff/sessions/route";
import { requireSessionActor } from "@/server/auth/require-session";
import { hasDatabase } from "@/server/db/client";
import { listPortalSessionsWithTitles, revokePortalSession } from "@/server/sessions/portal-sessions";
import { TenantScopeError } from "@/server/tenancy/errors";
import { jsonRequest, routeContext } from "@/test/requests";

jest.mock("@/server/auth/require-session", () => ({ requireSessionActor: jest.fn() }));
jest.mock("@/server/db/client", () => ({ hasDatabase: jest.fn() }));
jest.mock("@/server/sessions/portal-sessions", () => ({
  listPortalSessionsWithTitles: jest.fn(),
  revokePortalSession: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(requireSessionActor).mockResolvedValue({ type: "user", userId: "user_1", tenantId: "tenant_1" } as never);
  jest.mocked(hasDatabase).mockReturnValue(true);
});

describe("/api/bff/sessions", () => {
  it("lists the signed-in person's sessions", async () => {
    const sessions = [{ id: "s1", accountTitle: "App" }];
    jest.mocked(listPortalSessionsWithTitles).mockResolvedValue(sessions as never);
    const response = await GET(jsonRequest("/api/bff/sessions", "GET"), routeContext({}));
    await expect(response.json()).resolves.toEqual({ sessions });
    expect(listPortalSessionsWithTitles).toHaveBeenCalledWith("user_1");
  });

  it("answers 503 without a database", async () => {
    jest.mocked(hasDatabase).mockReturnValue(false);
    expect((await GET(jsonRequest("/api/bff/sessions", "GET"), routeContext({}))).status).toBe(503);
  });

  it("revokes one session and returns 204", async () => {
    const response = await POST(jsonRequest("/api/bff/sessions", "POST", { sessionId: "s1" }), routeContext({}));
    expect(response.status).toBe(204);
    expect(revokePortalSession).toHaveBeenCalledWith("user_1", "s1");
  });

  it("requires a session id", async () => {
    const response = await POST(jsonRequest("/api/bff/sessions", "POST", {}), routeContext({}));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "sessionId is required" });
  });

  it("does not reveal another person's session", async () => {
    jest.mocked(revokePortalSession).mockRejectedValue(new TenantScopeError("belongs to someone else"));
    const response = await POST(jsonRequest("/api/bff/sessions", "POST", { sessionId: "other" }), routeContext({}));
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Not found", code: "NOT_FOUND" });
  });
});
