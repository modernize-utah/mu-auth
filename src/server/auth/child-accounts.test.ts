import { HttpError } from "@/server/http/errors";
import {
  CREATE_CHILD_CONTRACT,
  childAccountEmailFor,
  createChildAccountService,
  emailCodeSignInAllowed,
  restrictedChildMayUseEmailCode,
  type ChildAccountRecord,
  type ChildAccountStore,
  type ParentAccount,
} from "@/server/auth/child-accounts";

const parent: ParentAccount = {
  id: "user_parent",
  email: "parent@example.com",
  parentUserId: null,
};

function memoryStore(seed: ChildAccountRecord[] = []): ChildAccountStore & { rows: ChildAccountRecord[] } {
  const rows = [...seed];
  return {
    rows,
    async findParentById(id) {
      if (id === parent.id) {
        return parent;
      }
      const child = rows.find((row) => row.id === id);
      return child ? { id: child.id, email: child.email, parentUserId: child.parentUserId } : null;
    },
    async findByEmail(email) {
      if (email === parent.email) {
        return { id: parent.id };
      }
      return rows.find((row) => row.email === email) ?? null;
    },
    async findByUsername(username) {
      return rows.find((row) => row.username === username) ?? null;
    },
    async createChild(input) {
      const row: ChildAccountRecord = {
        id: `user_child_${rows.length + 1}`,
        email: input.email,
        username: input.username,
        name: input.name,
        parentUserId: input.parentUserId,
        allowOauth: input.allowOauth,
        passwordHash: input.passwordHash,
      };
      rows.push(row);
      return row;
    },
  };
}

function service(store = memoryStore()) {
  return {
    store,
    accounts: createChildAccountService({
      store,
      hashPassword: async (password) => `hashed:${password}`,
      verifyPassword: async (hash, password) => hash === `hashed:${password}`,
      sendEmail: jest.fn(async () => undefined),
    }),
  };
}

describe("create child contract", () => {
  it("describes the fields a parent must send", () => {
    expect(CREATE_CHILD_CONTRACT.fields.username.required).toBe(true);
    expect(CREATE_CHILD_CONTRACT.fields.password.required).toBe(true);
    expect(CREATE_CHILD_CONTRACT.fields.parentAccountEmail.required).toBe(true);
    expect(CREATE_CHILD_CONTRACT.fields.firstName.required).toBe(true);
    expect(CREATE_CHILD_CONTRACT.fields.lastName.required).toBe(true);
    expect(CREATE_CHILD_CONTRACT.fields.allowOauth.required).toBe(false);
    expect(CREATE_CHILD_CONTRACT.fields.childAccountEmail.required).toBe(false);
    expect(CREATE_CHILD_CONTRACT.fields.childAccountEmail.requiredWhen).toEqual({ allowOauth: true });
  });
});

describe("email code sign-in", () => {
  it("allows a real inbox even when a child account cannot use OAuth", () => {
    expect(
      emailCodeSignInAllowed({
        email: "kid@example.com",
        factorOtp: false,
        parentUserId: parent.id,
        allowOauth: false,
      }),
    ).toBe(true);
    expect(
      restrictedChildMayUseEmailCode({
        email: "kid@example.com",
        parentUserId: parent.id,
        allowOauth: false,
      }),
    ).toBe(true);
  });

  it("keeps email codes off for a synthetic child address and for an adult who turned them off", () => {
    expect(
      emailCodeSignInAllowed({
        email: childAccountEmailFor("kid.one"),
        factorOtp: false,
        parentUserId: parent.id,
        allowOauth: false,
      }),
    ).toBe(false);
    expect(
      emailCodeSignInAllowed({
        email: "adult@example.com",
        factorOtp: false,
        parentUserId: null,
        allowOauth: true,
      }),
    ).toBe(false);
  });
});

describe("child accounts", () => {
  it("creates a child that signs in with the parent email and username", async () => {
    const { accounts, store } = service();
    const created = await accounts.create(parent.id, {
      username: "Kid.One",
      password: "correct-horse-battery",
      parentAccountEmail: "Parent@example.com",
      firstName: "Ada",
      lastName: "Lovelace",
    });

    expect(created).toMatchObject({
      username: "kid.one",
      firstName: "Ada",
      lastName: "Lovelace",
      allowOauth: false,
      childAccountEmail: null,
    });
    expect(store.rows[0]).toMatchObject({
      parentUserId: parent.id,
      email: childAccountEmailFor("kid.one"),
      passwordHash: "hashed:correct-horse-battery",
    });
  });

  it("requires a child email when OAuth is allowed", async () => {
    const { accounts } = service();
    await expect(
      accounts.create(parent.id, {
        username: "kid.oauth",
        password: "correct-horse-battery",
        parentAccountEmail: parent.email,
        firstName: "Ada",
        lastName: "Lovelace",
        allowOauth: true,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("stores the child email when OAuth is allowed", async () => {
    const { accounts, store } = service();
    const created = await accounts.create(parent.id, {
      username: "kid.oauth",
      password: "correct-horse-battery",
      parentAccountEmail: parent.email,
      firstName: "Ada",
      lastName: "Lovelace",
      allowOauth: true,
      childAccountEmail: "Kid@Example.com",
    });

    expect(created.allowOauth).toBe(true);
    expect(created.childAccountEmail).toBe("kid@example.com");
    expect(store.rows[0]?.email).toBe("kid@example.com");
  });

  it("rejects a parent email that does not belong to the signed-in person", async () => {
    const { accounts } = service();
    await expect(
      accounts.create(parent.id, {
        username: "kid.one",
        password: "correct-horse-battery",
        parentAccountEmail: "other@example.com",
        firstName: "Ada",
        lastName: "Lovelace",
      }),
    ).rejects.toBeInstanceOf(HttpError);
  });

  it("does not let a child account create another child", async () => {
    const store = memoryStore([
      {
        id: "user_child",
        email: "kid@example.com",
        username: "kid.one",
        name: "Ada Lovelace",
        parentUserId: parent.id,
        allowOauth: false,
        passwordHash: "hashed:correct-horse-battery",
      },
    ]);
    store.findParentById = async (id) =>
      id === "user_child" ? { id, email: "kid@example.com", parentUserId: parent.id } : parent;
    const { accounts } = service(store);

    await expect(
      accounts.create("user_child", {
        username: "kid.two",
        password: "correct-horse-battery",
        parentAccountEmail: "kid@example.com",
        firstName: "Alan",
        lastName: "Turing",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("signs a child in when the parent email, username, and password match", async () => {
    const sendEmail = jest.fn(async () => undefined);
    const store = memoryStore();
    const accounts = createChildAccountService({
      store,
      hashPassword: async (password) => `hashed:${password}`,
      verifyPassword: async (hash, password) => hash === `hashed:${password}`,
      sendEmail,
    });
    await accounts.create(parent.id, {
      username: "kid.one",
      password: "correct-horse-battery",
      parentAccountEmail: parent.email,
      firstName: "Ada",
      lastName: "Lovelace",
    });

    const signedIn = await accounts.signIn({
      parentAccountEmail: "Parent@example.com",
      username: "Kid.One",
      password: "correct-horse-battery",
    });

    expect(signedIn.userId).toBe(store.rows[0]?.id);
    expect(sendEmail).toHaveBeenCalledWith({
      to: parent.email,
      subject: "Child account signed in",
      text: expect.stringContaining("kid.one"),
    });
  });

  it("rejects a child sign-in when the parent email is wrong", async () => {
    const { accounts } = service();
    await accounts.create(parent.id, {
      username: "kid.one",
      password: "correct-horse-battery",
      parentAccountEmail: parent.email,
      firstName: "Ada",
      lastName: "Lovelace",
    });

    await expect(
      accounts.signIn({
        parentAccountEmail: "other@example.com",
        username: "kid.one",
        password: "correct-horse-battery",
      }),
    ).rejects.toMatchObject({ status: 401 });
  });
});
