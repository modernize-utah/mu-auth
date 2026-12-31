import { generateKeyPairSync, sign, verify } from "node:crypto";
import { configuredSocialProviders, visibleSocialProviders } from "@/lib/auth-providers";
import { APPLE_ISSUER, appleClientSecret, appleProfile, readAppleEvent, revokeAppleToken } from "@/server/auth/apple";

const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env = {
  APPLE_CLIENT_ID: "org.example.web",
  APPLE_TEAM_ID: "TEAM",
  APPLE_KEY_ID: "KEY",
  APPLE_PRIVATE_KEY: ec.privateKey.export({ format: "pem", type: "pkcs8" }).toString().replace(/\n/g, "\\n"),
};
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const decode = (part = "") => JSON.parse(Buffer.from(part, "base64url").toString());
const keys = async () => [{ ...rsa.publicKey.export({ format: "jwk" }), kid: "k1" }];

function notification(claims: object, header: object = { alg: "RS256", kid: "k1" }) {
  const unsigned = `${encode(header)}.${encode({ iss: APPLE_ISSUER, aud: env.APPLE_CLIENT_ID, ...claims })}`;
  return `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), rsa.privateKey).toString("base64url")}`;
}

describe("Sign in with Apple", () => {
  it("generates and renews an ES256 client secret", () => {
    const now = Date.now();
    const secret = appleClientSecret(env, now);
    const [header, body, signature] = secret.split(".");
    expect(decode(header)).toEqual({ alg: "ES256", kid: "KEY" });
    expect(decode(body)).toMatchObject({ iss: "TEAM", sub: "org.example.web", aud: APPLE_ISSUER });
    expect(verify("sha256", Buffer.from(`${header}.${body}`), { key: ec.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature!, "base64url"))).toBe(true);
    expect(appleClientSecret(env, now + 60_000)).toBe(secret);
    expect(appleClientSecret(env, now + 23.5 * 3_600_000)).not.toBe(secret);
    expect(appleClientSecret({ APPLE_CLIENT_SECRET: "static" })).toBe("static");
    expect(configuredSocialProviders(env).map((item) => item.provider)).toEqual(["apple"]);
  });

  it("fills in a missing name or email", () => {
    expect(appleProfile({ name: " Ada ", email: "a@b.c" })).toEqual({ name: "Ada" });
    expect(appleProfile({ sub: "1" })).toMatchObject({ name: "Apple user", emailVerified: false });
  });

  it("revokes tokens and reports failures", async () => {
    const send = jest.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, status: 503 });
    await revokeAppleToken("tok", env, send);
    expect(send.mock.calls[0][0]).toBe(`${APPLE_ISSUER}/auth/revoke`);
    expect(send.mock.calls[0][1].body).toContain("token=tok");
    await expect(revokeAppleToken("tok", env, send)).rejects.toThrow("503");
  });

  it("verifies notifications", async () => {
    const read = (token: string) => readAppleEvent(token, env.APPLE_CLIENT_ID, keys);
    const events = JSON.stringify({ type: "consent-revoked", sub: "s1" });
    expect(await read(notification({ events }))).toEqual({ type: "consent-revoked", sub: "s1" });
    expect(await read(notification({ events: { type: "account-delete", sub: "s1" } }))).toEqual({ type: "account-deleted", sub: "s1" });
    expect(await read(notification({ events: { type: "other", sub: "s1" } }))).toBe("ignored");
    expect(await read(notification({ events: { type: "other" } }))).toBeNull();
    expect(await read(notification({ events, aud: "someone-else" }))).toBeNull();
    expect(await read(notification({ events }, { alg: "none", kid: "k1" }))).toBeNull();
    expect(await read(`${notification({ events }).split(".").slice(0, 2).join(".")}.AAAA`)).toBeNull();
    expect(await read("a.b.c")).toBeNull();
    expect(await read("nope")).toBeNull();
  });

  it("applies iOS and hidden social rules", () => {
    const google = { authenticator: "google" };
    const apple = { authenticator: "apple" };
    expect(visibleSocialProviders([google, apple], { iosLoginMode: true })).toEqual([apple, google]);
    expect(visibleSocialProviders([google], { iosLoginMode: true })).toEqual([]);
    expect(visibleSocialProviders([google], {})).toEqual([google]);
    expect(visibleSocialProviders([apple], { hideSocialLogin: true })).toEqual([]);
  });
});
