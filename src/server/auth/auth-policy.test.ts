import { passkeyAmr, requestsMfa, sessionAuthForPath } from "@/lib/auth-strength";
import { guardedAttempt, takeAttempt } from "@/server/auth/attempts";
import { callbackState, isExplicitLinkState, mayReplaceSession, providerAdmission, requireRecentSignIn, retainedProviderTokens, sessionAuthRecord } from "@/server/auth/auth-policy";
import { needsName, postSignInPath } from "@/server/auth/post-sign-in";

const now = new Date();
const old = new Date(Date.now() - 3_600_000);

it("records how each session was authenticated", () => {
  expect(sessionAuthRecord({ path: "/sign-in/email", now })).toEqual({ authenticator: "email-password", amr: "pwd", authTime: now });
  expect(sessionAuthRecord({ path: "/callback/:id", providerId: "apple", now }).authenticator).toBe("apple");
  expect(sessionAuthRecord({ path: "/unknown" }).authTime).toBeNull();
  expect(sessionAuthRecord({ path: "/x", prepared: { authenticator: "passkey", amr: passkeyAmr(true) }, now }).amr).toBe("pop mfa");
  const previous = { authenticator: "email-password", amr: "pwd", authTime: now };
  expect(sessionAuthRecord({ path: "/two-factor/verify-totp", previous }).amr).toBe("pwd otp mfa");
  expect(sessionAuthRecord({ path: "/change-password", previous: { ...previous, authTime: old } }).authTime).toBe(old);
  expect(mayReplaceSession("/change-password")).toBe(true);
  expect(mayReplaceSession("/sign-in/email")).toBe(false);
  expect(() => requireRecentSignIn(old)).toThrow();
  expect(requestsMfa("urn:mu-auth:acr:mfa")).toBe(true);
  expect(passkeyAmr(false)).toEqual(["pop"]);
  for (const path of ["/sign-in/child", "/sign-in/email-authenticator", "/sign-in/second-factor/otp", "/two-factor/verify-totp", "/two-factor/verify-backup-code", "/email-challenge/poll"]) {
    expect(sessionAuthForPath(path)).not.toBeNull();
  }
});

it("keeps only Apple refresh tokens", () => {
  const tokens = { accessToken: "a", refreshToken: "r", idToken: "i" };
  expect(retainedProviderTokens({ providerId: "google", ...tokens })).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
  expect(retainedProviderTokens({ providerId: "apple", ...tokens })).toMatchObject({ accessToken: null, refreshToken: "r", idToken: null });
  expect(retainedProviderTokens({ providerId: "credential" })).toEqual({ providerId: "credential" });
});

it("limits provider admission and linking", () => {
  const account = { email: "a@b.c", parentUserId: null, allowOauth: false, factorProvider: true };
  const base = { providerId: "google", providerEmail: "A@b.c", explicitLink: true, account };
  expect(providerAdmission(base)).toBeUndefined();
  expect(providerAdmission({ ...base, account: null })).toBeUndefined();
  expect(providerAdmission({ ...base, providerEmail: "x@y.z" })).toEqual({ error: "email_does_not_match" });
  expect(providerAdmission({ ...base, providerId: "apple", providerEmail: "x@privaterelay.appleid.com" })).toBeUndefined();
  expect(providerAdmission({ ...base, explicitLink: false, account: { ...account, factorProvider: false } })).toEqual({ error: "factor_disabled" });
  expect(providerAdmission({ ...base, account: { ...account, parentUserId: "p" } })).toEqual({ error: "child_sign_in_required" });
  expect(callbackState(new Request("https://a.b/api/auth/callback/apple?state=s"))).toBe("s");
  expect(callbackState(undefined)).toBeNull();
  expect(isExplicitLinkState('{"link":{"userId":"u"}}')).toBe(true);
  expect(isExplicitLinkState(null)).toBe(false);
});

it("locks out repeated guesses", async () => {
  let count = 0;
  const store = { hit: async () => ++count, reset: async () => void (count = 0) };
  expect(await guardedAttempt(undefined, "k", async () => true)).toBe(true);
  expect(await guardedAttempt(store, "k", async () => true)).toBe(true);
  for (let i = 0; i < 5; i += 1) await guardedAttempt(store, "k", async () => false);
  await expect(guardedAttempt(store, "k", async () => true)).rejects.toThrow("Too many");
  await expect(takeAttempt(store, "k", { max: 1, windowMs: 1 })).rejects.toThrow();
});

it("chooses the next step after sign-in", () => {
  const person = { name: "Ada", email: "a@b.c", emailVerified: true, parentUserId: null, allowOauth: false, factorPasskey: true, _count: { passkeys: 0 } };
  const auth = { authenticator: "email-password", authTime: now };
  expect(needsName({ name: "" }, { authenticator: "apple", authTime: now })).toBe(false);
  expect(postSignInPath(null, auth, null, false)).toBe("/app");
  expect(postSignInPath({ ...person, name: "" }, auth, "/app", false)).toBe("/auth/finish?return_to=%2Fapp");
  expect(postSignInPath(person, auth, null, false)).toBe("/auth/setup");
  expect(postSignInPath(person, auth, null, true)).toBe("/app");
  expect(postSignInPath(person, auth, "/account", false)).toBe("/account");
});
