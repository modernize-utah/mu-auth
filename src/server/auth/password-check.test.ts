import {
  CHANGE_PASSWORD_CONTRACT,
  CHECK_PASSWORD_CONTRACT,
  SET_PASSWORD_CONTRACT,
  createPasswordCheckService,
} from "@/server/auth/password-check";
import { HttpError } from "@/server/http/errors";

const parent = { id: "user_parent", username: null, parentUserId: null };
const child = { id: "user_child", username: "kid.one", parentUserId: parent.id };
const stranger = { id: "user_stranger", username: "other.person", parentUserId: null };

function service(
  hashes: Record<string, string | null> = {
    user_parent: "hashed:correct-horse-battery",
    user_child: "hashed:child-password-1",
  },
) {
  const saved: Record<string, string> = {};
  return {
    saved,
    passwords: createPasswordCheckService({
      store: {
        async findById(id) {
          return [parent, child, stranger].find((row) => row.id === id) ?? null;
        },
        async findByUsername(username) {
          return [parent, child, stranger].find((row) => row.username === username) ?? null;
        },
      },
      findPasswordHash: async (userId) => hashes[userId] ?? null,
      verifyPassword: async (stored, password) => stored === `hashed:${password}`,
      hashPassword: async (password) => `hashed:${password}`,
      savePassword: async (userId, passwordHash) => {
        saved[userId] = passwordHash;
        hashes[userId] = passwordHash;
      },
    }),
  };
}

describe("password check", () => {
  it("publishes the password field contract", () => {
    expect(CHECK_PASSWORD_CONTRACT).toEqual({
      method: "POST",
      fields: {
        password: { type: "string", required: true, minLength: 12, maxLength: 128 },
        userId: { type: "string", required: false },
        username: { type: "string", required: false },
      },
    });
    expect(CHANGE_PASSWORD_CONTRACT.method).toBe("POST");
    expect(SET_PASSWORD_CONTRACT.fields.password.minLength).toBe(12);
  });

  it("accepts the signed-in person's current password", async () => {
    await expect(service().passwords.check("user_parent", "correct-horse-battery")).resolves.toEqual({ status: true });
  });

  it("lets a parent confirm a child password by username", async () => {
    await expect(
      service().passwords.check("user_parent", "child-password-1", { username: "Kid.One" }),
    ).resolves.toEqual({ status: true });
  });

  it("does not let a parent confirm a stranger password", async () => {
    await expect(
      service().passwords.check("user_parent", "correct-horse-battery", { userId: stranger.id }),
    ).rejects.toMatchObject({
      status: 403,
      code: "PASSWORD_FORBIDDEN",
    });
  });

  it("rejects a password that does not match", async () => {
    await expect(service().passwords.check("user_parent", "wrong-password-value")).rejects.toMatchObject({
      status: 401,
      code: "INVALID_PASSWORD",
    });
  });

  it("rejects an account that has no password", async () => {
    await expect(service({ user_parent: null }).passwords.check("user_parent", "correct-horse-battery")).rejects.toBeInstanceOf(
      HttpError,
    );
    await expect(service({ user_parent: null }).passwords.check("user_parent", "correct-horse-battery")).rejects.toMatchObject({
      status: 400,
      code: "PASSWORD_NOT_SET",
    });
  });

  it("rejects a password outside 12 to 128 characters", async () => {
    await expect(service().passwords.check("user_parent", "short")).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
    });
  });

  it("changes the password after the current password is confirmed", async () => {
    const current = service();
    await expect(
      current.passwords.change("user_parent", {
        currentPassword: "correct-horse-battery",
        newPassword: "new-correct-horse",
      }),
    ).resolves.toEqual({ status: true, userId: "user_parent" });
    expect(current.saved.user_parent).toBe("hashed:new-correct-horse");
  });

  it("lets a child change their own password", async () => {
    const current = service();
    await expect(
      current.passwords.change("user_child", {
        currentPassword: "child-password-1",
        newPassword: "new-child-password",
      }),
    ).resolves.toEqual({ status: true, userId: "user_child" });
    expect(current.saved.user_child).toBe("hashed:new-child-password");
  });

  it("does not let a child change a parent or stranger password", async () => {
    await expect(
      service().passwords.change("user_child", {
        currentPassword: "correct-horse-battery",
        newPassword: "new-correct-horse",
        userId: parent.id,
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: "PASSWORD_FORBIDDEN",
    });
    await expect(
      service().passwords.change("user_child", {
        currentPassword: "correct-horse-battery",
        newPassword: "new-correct-horse",
        username: stranger.username ?? undefined,
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: "PASSWORD_FORBIDDEN",
    });
  });

  it("lets a parent set a child password without the current password", async () => {
    const current = service();
    await expect(
      current.passwords.set("user_parent", {
        password: "new-child-password",
        username: "Kid.One",
      }),
    ).resolves.toEqual({ status: true, userId: "user_child" });
    expect(current.saved.user_child).toBe("hashed:new-child-password");
  });

  it("does not let a parent set their own password without the current password", async () => {
    await expect(
      service().passwords.set("user_parent", {
        password: "new-correct-horse",
        userId: "user_parent",
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: "PASSWORD_FORBIDDEN",
    });
  });

  it("requires a child account when setting a password", async () => {
    await expect(service().passwords.set("user_parent", { password: "new-child-password" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
    });
  });
});
