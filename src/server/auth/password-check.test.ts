import { CHECK_PASSWORD_CONTRACT, createPasswordCheckService } from "@/server/auth/password-check";
import { HttpError } from "@/server/http/errors";

function service(hash: string | null = "hashed:correct-horse-battery") {
  return createPasswordCheckService({
    findPasswordHash: async () => hash,
    verifyPassword: async (stored, password) => stored === `hashed:${password}`,
  });
}

describe("password check", () => {
  it("publishes the password field contract", () => {
    expect(CHECK_PASSWORD_CONTRACT).toEqual({
      method: "POST",
      fields: {
        password: { type: "string", required: true, minLength: 12, maxLength: 128 },
      },
    });
  });

  it("accepts the signed-in person's current password", async () => {
    await expect(service().check("user_1", "correct-horse-battery")).resolves.toEqual({ status: true });
  });

  it("rejects a password that does not match", async () => {
    await expect(service().check("user_1", "wrong-password-value")).rejects.toMatchObject({
      status: 401,
      code: "INVALID_PASSWORD",
    });
  });

  it("rejects an account that has no password", async () => {
    await expect(service(null).check("user_1", "correct-horse-battery")).rejects.toBeInstanceOf(HttpError);
    await expect(service(null).check("user_1", "correct-horse-battery")).rejects.toMatchObject({
      status: 400,
      code: "PASSWORD_NOT_SET",
    });
  });

  it("rejects a password outside 12 to 128 characters", async () => {
    await expect(service().check("user_1", "short")).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
    });
  });
});
