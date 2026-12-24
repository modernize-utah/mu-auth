import { bearerToken, oauthError, oauthJson, oauthUnavailable, readTokenParams } from "@/server/oauth/http";
import { formRequest, jsonRequest } from "@/test/requests";

describe("oauth http helpers", () => {
  it("returns RFC 6749 errors that are never cached", async () => {
    const response = oauthError("invalid_grant", "Code expired", 400);
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ error: "invalid_grant", error_description: "Code expired" });
  });

  it("returns token JSON without caching", async () => {
    const response = oauthJson({ access_token: "a" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ access_token: "a" });
  });

  it("reports an unconfigured server as temporarily unavailable", () => {
    expect(oauthUnavailable().status).toBe(503);
  });

  it("reads a form body", async () => {
    const params = await readTokenParams(formRequest("/oauth/token", { grant_type: "authorization_code", code: "c" }));
    expect(params.get("grant_type")).toBe("authorization_code");
    expect(params.get("code")).toBe("c");
  });

  it("reads string values from a JSON body and ignores the rest", async () => {
    const params = await readTokenParams(jsonRequest("/oauth/token", "POST", { grant_type: "refresh_token", extra: 1 }));
    expect(params.get("grant_type")).toBe("refresh_token");
    expect(params.has("extra")).toBe(false);
  });

  it("treats a malformed JSON body as empty", async () => {
    const request = new Request("http://localhost/oauth/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    expect([...(await readTokenParams(request)).keys()]).toEqual([]);
  });

  it("takes client credentials from HTTP Basic authentication", async () => {
    const basic = Buffer.from(`${encodeURIComponent("muc_id")}:${encodeURIComponent("mus:secret")}`).toString("base64");
    const params = await readTokenParams(formRequest("/oauth/token", { grant_type: "refresh_token" }, { authorization: `Basic ${basic}` }));
    expect(params.get("client_id")).toBe("muc_id");
    expect(params.get("client_secret")).toBe("mus:secret");
  });

  it("keeps body credentials over Basic credentials", async () => {
    const basic = Buffer.from("other:other-secret").toString("base64");
    const params = await readTokenParams(
      formRequest("/oauth/token", { client_id: "muc_body", client_secret: "body-secret" }, { authorization: `Basic ${basic}` }),
    );
    expect(params.get("client_id")).toBe("muc_body");
    expect(params.get("client_secret")).toBe("body-secret");
  });

  it("reads a bearer token case-insensitively", () => {
    expect(bearerToken(jsonRequest("/oauth/userinfo", "GET", undefined, { authorization: "bearer  abc " }))).toBe("abc");
    expect(bearerToken(jsonRequest("/oauth/userinfo", "GET", undefined, { authorization: "Basic abc" }))).toBe("");
    expect(bearerToken(jsonRequest("/oauth/userinfo", "GET"))).toBe("");
  });
});
