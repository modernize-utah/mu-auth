import { BffRequestError, bffFetch, multipartBody } from "@/lib/bff-client";
import { mockFetch, requestJson } from "@/test/fetch";

describe("bffFetch", () => {
  it("sends JSON and returns the parsed body", async () => {
    const fetchMock = mockFetch({ "POST /api/bff/accounts": { body: { account: { id: "a1" } } } });
    await expect(bffFetch("/api/bff/accounts", { method: "POST", json: { title: "App" } })).resolves.toEqual({ account: { id: "a1" } });
    expect(requestJson(fetchMock, "POST")).toEqual({ title: "App" });
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ "content-type": "application/json" });
  });

  it("returns undefined for 204", async () => {
    mockFetch({ "POST /api/bff/sessions": { status: 204 } });
    await expect(bffFetch("/api/bff/sessions", { method: "POST", json: {} })).resolves.toBeUndefined();
  });

  it("throws the server message and code", async () => {
    mockFetch({ "PUT /api/bff/me/factors": { status: 409, body: { error: "Set up an authenticator", code: "AUTHENTICATOR_REQUIRED" } } });
    const failure = bffFetch("/api/bff/me/factors", { method: "PUT", json: {} });
    await expect(failure).rejects.toBeInstanceOf(BffRequestError);
    await expect(failure).rejects.toMatchObject({ status: 409, message: "Set up an authenticator", code: "AUTHENTICATOR_REQUIRED" });
  });

  it("falls back to a generic message", async () => {
    mockFetch({});
    await expect(bffFetch("/api/bff/unknown")).rejects.toMatchObject({ status: 404, message: "No mock for GET /api/bff/unknown" });
    global.fetch = jest.fn(async () => ({ ok: false, status: 500, json: async () => Promise.reject(new Error("html")) }) as unknown as Response);
    await expect(bffFetch("/api/bff/me")).rejects.toMatchObject({ status: 500, message: "Request failed" });
  });
});

describe("multipartBody", () => {
  it("puts config JSON and an optional file in the form", () => {
    const file = new File(["x"], "logo.png", { type: "image/png" });
    const body = multipartBody({ title: "App" }, file);
    expect(body.get("config")).toBe('{"title":"App"}');
    expect((body.get("file") as File).name).toBe("logo.png");
    expect(multipartBody({}).has("file")).toBe(false);
  });
});
