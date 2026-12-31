import { challengeAllowed, createChallengeService, normalizeChallengeEmail, ownershipDecision, type ChallengeAccount } from "@/server/auth/email-challenge";

const account: ChallengeAccount = { id: "u", email: "a@b.co", emailVerified: true, parentUserId: null, allowOauth: false, factorOtp: true, factorEmailPassword: true };

function setup(found: ChallengeAccount | null = account) {
  const rows = new Map<string, string>();
  const hits = new Map<string, number>();
  const mail: string[] = [];
  const service = createChallengeService({
    store: {
      create: async (id, value) => void rows.set(id, value),
      read: async (id) => rows.get(id) ?? null,
      swap: async (id, previous, next) => rows.get(id) === previous && Boolean(rows.set(id, next)),
      remove: async (id, previous) => (previous === undefined || rows.get(id) === previous) && rows.delete(id),
    },
    attempts: { hit: async (key) => hits.set(key, (hits.get(key) ?? 0) + 1).get(key)!, reset: async (key) => void hits.delete(key) },
    secret: "secret",
    baseUrl: "https://auth.test",
    findAccount: async () => found,
    sendEmail: async ({ text }) => void mail.push(text),
  });
  const start = (purpose: "sign-in" | "sign-up" | "reset" = "sign-in") => service.start({ email: " A@b.co ", purpose, appName: "Demo" });
  const code = () => /code is (\d{6})/.exec(mail[0] ?? "")![1]!;
  const token = () => /token=(\S+)/.exec(mail[0] ?? "")![1]!;
  return { service, start, code, token, mail };
}

it("applies account restrictions", () => {
  expect(() => normalizeChallengeEmail("nope")).toThrow();
  expect(() => normalizeChallengeEmail("x@child.accounts.invalid")).toThrow();
  expect(challengeAllowed("reset", null)).toBe(false);
  expect(() => challengeAllowed("sign-in", { ...account, factorOtp: false })).toThrow();
  expect(() => challengeAllowed("sign-up", account)).toThrow("already exists");
  expect(() => challengeAllowed("reset", { ...account, parentUserId: "p" })).toThrow("parent");
  expect(challengeAllowed("reset", account)).toBe(true);
  expect(challengeAllowed("verify", account)).toBe(false);
});

it("decides what happens to unverified credentials", () => {
  const held = { password: true, authenticator: true, other: false };
  const unverified = { emailVerified: false, parentUserId: null };
  expect(ownershipDecision(account, held)).toEqual({ kind: "admit" });
  expect(ownershipDecision(unverified, held)).toEqual({ kind: "prove", methods: ["password", "authenticator"], canDiscard: true });
  expect(ownershipDecision({ ...unverified, parentUserId: "p" }, held)).toMatchObject({ canDiscard: false });
  expect(ownershipDecision(unverified, { password: false, authenticator: false, other: false })).toEqual({ kind: "admit" });
});

it("proves a code once, only in the same browser", async () => {
  const { service, start, code } = setup(null);
  const { cookie, match } = await start("sign-up");
  expect(match).toBeNull();
  await expect(start("sign-up")).rejects.toThrow("Too many");
  await expect(service.prove(`${cookie.split(".")[0]}.other`, "sign-up", code())).rejects.toThrow();
  await expect(service.prove(cookie, "reset", code())).rejects.toThrow();
  await expect(service.proven(cookie, "sign-up")).rejects.toThrow();
  await service.prove(cookie, "sign-up", code());
  const handle = await service.proven(cookie, "sign-up");
  expect((await service.consume(handle)).email).toBe("a@b.co");
  await expect(service.consume(handle)).rejects.toThrow();
});

it("burns a challenge after too many wrong codes", async () => {
  const { service, start } = setup(null);
  const { cookie, } = await start("reset");
  for (let i = 0; i < 5; i += 1) await expect(service.prove(cookie, "reset", "000000")).rejects.toThrow("not accepted");
  await expect(service.prove(cookie, "reset", "000000")).rejects.toThrow("expired");
});

it("completes a link only in the browser that asked", async () => {
  const { service, start, token, mail } = setup();
  const { cookie, match } = await start();
  expect(mail[0]).not.toContain(`choose ${match}`);
  expect(await service.claim(cookie)).toBeNull();
  const link = await service.describeLink(token());
  expect(link.appName).toBe("Demo");
  expect(link.choices).toContain(match);
  await expect(service.claim(token())).rejects.toThrow();
  expect(await service.answerLink(token(), match)).toBe(true);
  await expect(service.answerLink(token(), match)).rejects.toThrow();
  expect((await service.claim(cookie))?.challenge.status).toBe("proven");
  await expect(service.claim(cookie)).rejects.toThrow();
});

it("stops the sign-in on a wrong number", async () => {
  const { service, start, token } = setup();
  const { cookie } = await start();
  expect(await service.answerLink(token(), 1)).toBe(false);
  await expect(service.claim(cookie)).rejects.toThrow();
});
