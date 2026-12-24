import * as z from "zod";
import { AccountAccessError } from "@/server/accounts/errors";
import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
import { parseBody, toErrorResponse, withAccountActor, withSessionActor } from "@/server/http/bff";
import { HttpError, StorageUnavailableError } from "@/server/http/errors";
import { TenantScopeError, ValidationError } from "@/server/tenancy/errors";
import { jsonRequest, routeContext } from "@/test/requests";

jest.mock("@/server/auth/require-session", () => ({ requireSessionActor: jest.fn() }));
jest.mock("@/server/accounts/runtime", () => ({ getAccountService: jest.fn() }));

const actor = { type: "user" as const, userId: "user_1", tenantId: "tenant_1" };
const schema = z.object({ title: z.string().min(1, "Title is required") });

async function body(response: Response) {
  return { status: response.status, json: await response.json() };
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("toErrorResponse", () => {
  it.each([
    [new ValidationError("Bad slug"), 400, { error: "Bad slug" }],
    [new AccountAccessError("Owners only", 403), 403, { error: "Owners only" }],
    [new StorageUnavailableError(), 503, { error: "Image storage is not configured on this server." }],
    [new HttpError("Conflict", 409, "AUTHENTICATOR_REQUIRED"), 409, { error: "Conflict", code: "AUTHENTICATOR_REQUIRED" }],
  ])("maps %p", async (error, status, json) => {
    await expect(body(toErrorResponse(error))).resolves.toEqual({ status, json });
  });

  it("hides tenant scope details behind Not found", async () => {
    await expect(body(toErrorResponse(new TenantScopeError("Row belongs to tenant_2")))).resolves.toEqual({
      status: 404,
      json: { error: "Not found", code: "NOT_FOUND" },
    });
  });

  it("rethrows an unknown error so it reaches the platform error handler", () => {
    expect(() => toErrorResponse(new Error("boom"))).toThrow("boom");
  });
});

describe("parseBody", () => {
  it("parses JSON with the schema", async () => {
    await expect(parseBody(jsonRequest("/x", "POST", { title: "Hi" }), schema)).resolves.toEqual({ data: { title: "Hi" }, file: undefined });
  });

  it("reports the first schema issue as a 400", async () => {
    await expect(parseBody(jsonRequest("/x", "POST", { title: "" }), schema)).rejects.toMatchObject({
      status: 400,
      message: "Title is required",
      code: "INVALID_REQUEST",
    });
  });

  it("reads multipart config and a non-empty file", async () => {
    const form = new FormData();
    form.set("config", JSON.stringify({ title: "Logo" }));
    form.set("file", new File([new Uint8Array([1, 2, 3])], "logo.png", { type: "image/png" }));
    const request = new Request("http://localhost/x", { method: "POST", body: form });
    const parsed = await parseBody(request, schema);
    expect(parsed.data).toEqual({ title: "Logo" });
    expect(parsed.file?.name).toBe("logo.png");
  });

  it("drops an empty file and rejects malformed config", async () => {
    const form = new FormData();
    form.set("config", "{nope");
    form.set("file", new File([], "empty.png"));
    const request = new Request("http://localhost/x", { method: "POST", body: form });
    await expect(parseBody(request, schema)).rejects.toBeInstanceOf(HttpError);
  });
});

describe("withSessionActor", () => {
  it("returns the session error before the handler runs", async () => {
    jest.mocked(requireSessionActor).mockResolvedValue(Response.json({ error: "Sign in required" }, { status: 401 }));
    const handler = jest.fn();
    const response = await withSessionActor(handler)(jsonRequest("/x", "GET"), routeContext({}));
    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects an actor without a user, such as an API key", async () => {
    jest.mocked(requireSessionActor).mockResolvedValue({ type: "api-key", tenantId: "tenant_1" } as never);
    const response = await withSessionActor(jest.fn())(jsonRequest("/x", "GET"), routeContext({}));
    expect(response.status).toBe(401);
  });

  it("passes the actor and params, and maps thrown errors", async () => {
    jest.mocked(requireSessionActor).mockResolvedValue(actor as never);
    const route = withSessionActor<{ id: string }>(async ({ actor: current, params }) => {
      if (params.id === "missing") {
        throw new TenantScopeError("nope");
      }
      return Response.json({ user: current.userId, id: params.id });
    });
    await expect(body(await route(jsonRequest("/x", "GET"), routeContext({ id: "a" })))).resolves.toEqual({
      status: 200,
      json: { user: "user_1", id: "a" },
    });
    expect((await route(jsonRequest("/x", "GET"), routeContext({ id: "missing" }))).status).toBe(404);
  });
});

describe("withAccountActor", () => {
  it("answers 503 when the account service is not configured", async () => {
    jest.mocked(requireSessionActor).mockResolvedValue(actor as never);
    jest.mocked(getAccountService).mockReturnValue(null);
    const handler = jest.fn();
    const response = await withAccountActor(handler)(jsonRequest("/x", "GET"), routeContext({}));
    expect(response.status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });

  it("hands the account service to the handler", async () => {
    const accounts = { list: jest.fn() };
    jest.mocked(requireSessionActor).mockResolvedValue(actor as never);
    jest.mocked(getAccountService).mockReturnValue(accounts as never);
    const handler = jest.fn(async () => new Response(null, { status: 204 }));
    await withAccountActor(handler)(jsonRequest("/x", "GET"), routeContext({}));
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ accounts }));
  });
});
