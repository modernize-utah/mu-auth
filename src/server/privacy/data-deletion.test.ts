import { createHmac } from "node:crypto";
import {
  createDeletionConfirmation,
  deletionConfirmationIsValid,
  planDeletion,
  readFacebookSignedRequest,
  requestDataDeletion,
  type DeletionStore,
  type UserDeletionTarget,
} from "@/server/privacy/data-deletion";

const secret = "test-app-secret";
const confirmationSecret = "test-confirmation-secret";

function facebookRequest(payload: Record<string, unknown>, appSecret = secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", appSecret).update(body).digest("base64url");
  return `${signature}.${body}`;
}

function target(overrides: Partial<UserDeletionTarget> = {}): UserDeletionTarget {
  return {
    userId: "user_facebook",
    email: "ada@example.com",
    memberships: [
      { tenantId: "tenant_personal", role: "owner", memberCount: 1 },
      { tenantId: "tenant_shared", role: "owner", memberCount: 2 },
    ],
    ...overrides,
  };
}

function store(found: UserDeletionTarget | null = target()): DeletionStore & {
  deleted: ReturnType<typeof planDeletion>[];
} {
  const deleted: ReturnType<typeof planDeletion>[] = [];
  return {
    deleted,
    async findByFacebookAccount(accountId) {
      return found && accountId === "218471" ? found : null;
    },
    async findByUserId(userId) {
      return found && userId === found.userId ? found : null;
    },
    async deleteIdentity(plan) {
      deleted.push(plan);
    },
  };
}

describe("facebook signed request", () => {
  const now = Date.parse("2026-12-05T18:00:00Z");

  it("reads the Facebook user id from a valid signed request", () => {
    const signed = facebookRequest({
      algorithm: "HMAC-SHA256",
      user_id: "218471",
      issued_at: now / 1000,
    });
    expect(readFacebookSignedRequest(signed, secret, now)).toEqual({ userId: "218471" });
  });

  it("rejects a tampered payload, the wrong secret, and an expired request", () => {
    const signed = facebookRequest({
      algorithm: "HMAC-SHA256",
      user_id: "218471",
      issued_at: now / 1000,
      expires: now / 1000 - 10,
    });
    expect(readFacebookSignedRequest(signed, secret, now)).toBeNull();
    expect(readFacebookSignedRequest(`${signed}x`, secret, now)).toBeNull();
    expect(
      readFacebookSignedRequest(
        facebookRequest({ algorithm: "HMAC-SHA256", user_id: "218471", issued_at: now / 1000 }, "other"),
        secret,
        now,
      ),
    ).toBeNull();
  });
});

describe("deletion plan", () => {
  it("removes an application only when this person is its only member", () => {
    expect(planDeletion(target())).toEqual({
      userId: "user_facebook",
      email: "ada@example.com",
      deleteTenantIds: ["tenant_personal"],
      leaveTenantIds: ["tenant_shared"],
    });
  });
});

describe("deletion confirmation", () => {
  it("accepts a code this portal issued and rejects a changed one", () => {
    const code = createDeletionConfirmation(confirmationSecret);
    expect(code).not.toContain("ada@example.com");
    expect(deletionConfirmationIsValid(code, confirmationSecret)).toBe(true);
    expect(deletionConfirmationIsValid(`${code}x`, confirmationSecret)).toBe(false);
  });
});

describe("requestDataDeletion", () => {
  const now = Date.parse("2026-12-05T18:00:00Z");
  const signed = facebookRequest({
    algorithm: "HMAC-SHA256",
    user_id: "218471",
    issued_at: now / 1000,
  });

  it("deletes the Facebook person and returns a confirmation Meta can check", async () => {
    const people = store();
    const result = await requestDataDeletion(
      {
        signedRequest: signed,
        sessionUserId: "user_other",
        originAllowed: false,
        confirmed: false,
        appSecret: secret,
        confirmationSecret,
        now,
      },
      people,
    );
    expect(result).toMatchObject({ status: 200 });
    expect(people.deleted).toEqual([planDeletion(target())]);
    if (result.status === 200) {
      expect(deletionConfirmationIsValid(result.confirmationCode, confirmationSecret)).toBe(true);
    }
  });

  it("confirms deletion when Facebook has no matching person and does not delete anyone else", async () => {
    const people = store(null);
    const result = await requestDataDeletion(
      {
        signedRequest: signed,
        sessionUserId: "user_other",
        originAllowed: true,
        confirmed: true,
        appSecret: secret,
        confirmationSecret,
        now,
      },
      people,
    );
    expect(result.status).toBe(200);
    expect(people.deleted).toEqual([]);
  });

  it("rejects a bad Facebook signature without deleting the signed-in person", async () => {
    const people = store();
    const result = await requestDataDeletion(
      {
        signedRequest: "bad.signature",
        sessionUserId: "user_facebook",
        originAllowed: true,
        confirmed: true,
        appSecret: secret,
        confirmationSecret,
        now,
      },
      people,
    );
    expect(result).toEqual({ status: 400, error: "invalid_signed_request" });
    expect(people.deleted).toEqual([]);
  });

  it("deletes the signed-in person from this site", async () => {
    const people = store();
    const result = await requestDataDeletion(
      {
        signedRequest: null,
        sessionUserId: "user_facebook",
        originAllowed: true,
        confirmed: true,
        appSecret: null,
        confirmationSecret,
        now,
      },
      people,
    );
    expect(result.status).toBe(200);
    expect(people.deleted).toEqual([planDeletion(target())]);
  });

  it("refuses a signed-in deletion from another site or without confirmation", async () => {
    const people = store();
    expect(
      await requestDataDeletion(
        {
          signedRequest: null,
          sessionUserId: "user_facebook",
          originAllowed: false,
          confirmed: true,
          appSecret: null,
          confirmationSecret,
          now,
        },
        people,
      ),
    ).toEqual({ status: 401, error: "sign_in_required" });
    expect(
      await requestDataDeletion(
        {
          signedRequest: null,
          sessionUserId: "user_facebook",
          originAllowed: true,
          confirmed: false,
          appSecret: null,
          confirmationSecret,
          now,
        },
        people,
      ),
    ).toEqual({ status: 400, error: "confirmation_required" });
    expect(people.deleted).toEqual([]);
  });
});
