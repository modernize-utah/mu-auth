import { UPDATE_USERNAME_CONTRACT, createUsernameUpdateService } from "@/server/auth/username-update";
import { childAccountEmailFor } from "@/server/auth/child-accounts";

const parent = {
  id: "user_parent",
  username: "parent.one",
  email: "parent@example.com",
  parentUserId: null,
};
const child = {
  id: "user_child",
  username: "kid.one",
  email: childAccountEmailFor("kid.one"),
  parentUserId: parent.id,
};
const stranger = {
  id: "user_stranger",
  username: "other.person",
  email: "other@example.com",
  parentUserId: null,
};

function service(seed = [parent, child, stranger]) {
  const rows = seed.map((row) => ({ ...row }));
  return {
    rows,
    usernames: createUsernameUpdateService({
      store: {
        async findById(id) {
          return rows.find((row) => row.id === id) ?? null;
        },
        async findByUsername(username) {
          return rows.find((row) => row.username === username) ?? null;
        },
        async findByEmail(email) {
          return rows.find((row) => row.email === email) ?? null;
        },
        async saveUsername(userId, username, email) {
          const row = rows.find((entry) => entry.id === userId);
          if (!row) {
            return;
          }
          row.username = username;
          if (email) {
            row.email = email;
          }
        },
      },
    }),
  };
}

describe("username update", () => {
  it("publishes the username field contract", () => {
    expect(UPDATE_USERNAME_CONTRACT).toEqual({
      method: "POST",
      fields: {
        username: { type: "string", required: true, minLength: 3, maxLength: 30 },
      },
    });
  });

  it("lets a child change their own username", async () => {
    const current = service();
    await expect(current.usernames.update("user_child", { username: "Kid.Two" })).resolves.toEqual({
      status: true,
      userId: "user_child",
      username: "kid.two",
      email: childAccountEmailFor("kid.two"),
    });
    expect(current.rows.find((row) => row.id === "user_child")).toMatchObject({
      username: "kid.two",
      email: childAccountEmailFor("kid.two"),
    });
  });

  it("keeps a real email when the username changes", async () => {
    const current = service();
    await expect(current.usernames.update("user_parent", { username: "parent.two" })).resolves.toEqual({
      status: true,
      userId: "user_parent",
      username: "parent.two",
      email: "parent@example.com",
    });
    expect(current.rows.find((row) => row.id === "user_parent")).toMatchObject({
      username: "parent.two",
      email: "parent@example.com",
    });
  });

  it("lets a signed-in person keep the same username", async () => {
    await expect(service().usernames.update("user_child", { username: "kid.one" })).resolves.toEqual({
      status: true,
      userId: "user_child",
      username: "kid.one",
      email: childAccountEmailFor("kid.one"),
    });
  });

  it("rejects a username someone else already uses", async () => {
    await expect(service().usernames.update("user_child", { username: "other.person" })).rejects.toMatchObject({
      status: 409,
      code: "USERNAME_TAKEN",
    });
  });

  it("rejects a username outside 3 to 30 letters, numbers, dots, or underscores", async () => {
    await expect(service().usernames.update("user_child", { username: "no" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
    });
  });
});
