import { HttpError } from "@/server/http/errors";
import {
  AUTHENTICATE_PINCODE_CONTRACT,
  CREATE_PINCODE_CONTRACT,
  UPDATE_PINCODE_CONTRACT,
  createPincodeService,
  type PincodeStore,
  type PincodeUser,
} from "@/server/auth/pincode";

const parent: PincodeUser = {
  id: "user_parent",
  username: null,
  parentUserId: null,
  pincodeHash: null,
  pincodeFailedCount: 0,
  pincodeLockedUntil: null,
};

const child: PincodeUser = {
  id: "user_child",
  username: "kid.one",
  parentUserId: parent.id,
  pincodeHash: null,
  pincodeFailedCount: 0,
  pincodeLockedUntil: null,
};

const stranger: PincodeUser = {
  id: "user_stranger",
  username: "other.person",
  parentUserId: null,
  pincodeHash: null,
  pincodeFailedCount: 0,
  pincodeLockedUntil: null,
};

function memoryStore(seed: PincodeUser[] = [parent, child, stranger]): PincodeStore & { rows: PincodeUser[] } {
  const rows = seed.map((row) => ({ ...row }));
  return {
    rows,
    async findById(id) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async findByUsername(username) {
      return rows.find((row) => row.username === username) ?? null;
    },
    async savePincode(userId, pincodeHash) {
      const row = rows.find((entry) => entry.id === userId);
      if (!row) {
        throw new Error("missing user");
      }
      row.pincodeHash = pincodeHash;
      row.pincodeFailedCount = 0;
      row.pincodeLockedUntil = null;
    },
    async recordFailure(userId, failedCount, lockedUntil) {
      const row = rows.find((entry) => entry.id === userId);
      if (!row) {
        throw new Error("missing user");
      }
      row.pincodeFailedCount = failedCount;
      row.pincodeLockedUntil = lockedUntil;
    },
    async clearFailures(userId) {
      const row = rows.find((entry) => entry.id === userId);
      if (!row) {
        throw new Error("missing user");
      }
      row.pincodeFailedCount = 0;
      row.pincodeLockedUntil = null;
    },
  };
}

function service(store = memoryStore(), now = () => new Date("2026-12-26T12:00:00.000Z")) {
  return {
    store,
    pincodes: createPincodeService({
      store,
      hashPincode: async (pincode) => `hashed:${pincode}`,
      verifyPincode: async (hash, pincode) => hash === `hashed:${pincode}`,
      now,
    }),
  };
}

describe("pincode contracts", () => {
  it("describes the create and authenticate fields", () => {
    expect(CREATE_PINCODE_CONTRACT).toEqual({
      method: "POST",
      fields: {
        pincode: { type: "string", required: true, pattern: "^\\d{6}$" },
        userId: { type: "string", required: false },
        username: { type: "string", required: false },
      },
    });
    expect(AUTHENTICATE_PINCODE_CONTRACT).toEqual(CREATE_PINCODE_CONTRACT);
    expect(UPDATE_PINCODE_CONTRACT).toEqual({
      ...CREATE_PINCODE_CONTRACT,
      method: "PATCH",
    });
  });
});

describe("pincode status", () => {
  it("reports whether the signed-in person or a child has a pincode", async () => {
    const { pincodes } = service();
    await expect(pincodes.status(parent.id)).resolves.toEqual({ hasPincode: false, userId: parent.id });
    await pincodes.create(parent.id, { pincode: "482917" });
    await expect(pincodes.status(parent.id)).resolves.toEqual({ hasPincode: true, userId: parent.id });
    await expect(pincodes.status(parent.id, { username: "kid.one" })).resolves.toEqual({
      hasPincode: false,
      userId: child.id,
    });
  });
});

describe("pincode create", () => {
  it("lets a signed-in person create a pincode for themselves", async () => {
    const { pincodes, store } = service();
    await expect(pincodes.create(parent.id, { pincode: "482917" })).resolves.toEqual({
      status: true,
      userId: parent.id,
    });
    expect(store.rows.find((row) => row.id === parent.id)?.pincodeHash).toBe("hashed:482917");
  });

  it("lets a parent create a pincode for their child by id or username", async () => {
    const { pincodes, store } = service();
    await expect(pincodes.create(parent.id, { pincode: "193746", userId: child.id })).resolves.toEqual({
      status: true,
      userId: child.id,
    });
    await expect(pincodes.create(parent.id, { pincode: "580264", username: "Kid.One" })).resolves.toEqual({
      status: true,
      userId: child.id,
    });
    expect(store.rows.find((row) => row.id === child.id)?.pincodeHash).toBe("hashed:580264");
  });

  it("lets a child create a pincode for themselves", async () => {
    const { pincodes, store } = service();
    await expect(pincodes.create(child.id, { pincode: "274819" })).resolves.toEqual({
      status: true,
      userId: child.id,
    });
    expect(store.rows.find((row) => row.id === child.id)?.pincodeHash).toBe("hashed:274819");
  });

  it("does not let a person create a pincode for anyone else", async () => {
    const { pincodes } = service();
    await expect(pincodes.create(parent.id, { pincode: "482917", userId: stranger.id })).rejects.toMatchObject({
      status: 403,
      code: "PINCODE_FORBIDDEN",
    });
    await expect(pincodes.create(child.id, { pincode: "482917", userId: parent.id })).rejects.toMatchObject({
      status: 403,
      code: "PINCODE_FORBIDDEN",
    });
    await expect(pincodes.create(stranger.id, { pincode: "482917", username: "kid.one" })).rejects.toMatchObject({
      status: 403,
      code: "PINCODE_FORBIDDEN",
    });
  });

  it("rejects a pincode that is not six digits", async () => {
    const { pincodes } = service();
    await expect(pincodes.create(parent.id, { pincode: "12345" })).rejects.toBeInstanceOf(HttpError);
    await expect(pincodes.create(parent.id, { pincode: "12345a" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
    });
    await expect(pincodes.create(parent.id, { pincode: "1234567" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
    });
  });
});

describe("pincode authenticate", () => {
  it("accepts the matching pincode for the signed-in person or their child", async () => {
    const { pincodes } = service();
    await pincodes.create(parent.id, { pincode: "482917" });
    await pincodes.create(parent.id, { pincode: "193746", userId: child.id });

    await expect(pincodes.authenticate(parent.id, { pincode: "482917" })).resolves.toEqual({ status: true });
    await expect(pincodes.authenticate(parent.id, { pincode: "193746", username: "kid.one" })).resolves.toEqual({
      status: true,
    });
    await expect(pincodes.authenticate(child.id, { pincode: "193746" })).resolves.toEqual({ status: true });
  });

  it("rejects a pincode that does not match", async () => {
    const { pincodes } = service();
    await pincodes.create(parent.id, { pincode: "482917" });
    await expect(pincodes.authenticate(parent.id, { pincode: "000000" })).rejects.toMatchObject({
      status: 401,
      code: "INVALID_PINCODE",
    });
  });

  it("rejects authentication when no pincode is set", async () => {
    const { pincodes } = service();
    await expect(pincodes.authenticate(parent.id, { pincode: "482917" })).rejects.toMatchObject({
      status: 400,
      code: "PINCODE_NOT_SET",
    });
  });

  it("does not let a person authenticate someone else's pincode", async () => {
    const { pincodes } = service();
    await pincodes.create(stranger.id, { pincode: "482917" });
    await expect(pincodes.authenticate(parent.id, { pincode: "482917", userId: stranger.id })).rejects.toMatchObject({
      status: 403,
      code: "PINCODE_FORBIDDEN",
    });
  });

  it("locks the pincode after five failed attempts", async () => {
    const { pincodes } = service();
    await pincodes.create(parent.id, { pincode: "482917" });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(pincodes.authenticate(parent.id, { pincode: "000000" })).rejects.toMatchObject({
        code: "INVALID_PINCODE",
      });
    }
    await expect(pincodes.authenticate(parent.id, { pincode: "482917" })).rejects.toMatchObject({
      status: 423,
      code: "PINCODE_LOCKED",
    });
  });
});

describe("pincode update", () => {
  it("lets a signed-in person replace their own pincode", async () => {
    const { pincodes, store } = service();
    await pincodes.create(parent.id, { pincode: "482917" });

    await expect(pincodes.update(parent.id, { pincode: "610384" })).resolves.toEqual({
      status: true,
      userId: parent.id,
    });
    expect(store.rows.find((row) => row.id === parent.id)?.pincodeHash).toBe("hashed:610384");
    await expect(pincodes.authenticate(parent.id, { pincode: "482917" })).rejects.toMatchObject({
      code: "INVALID_PINCODE",
    });
    await expect(pincodes.authenticate(parent.id, { pincode: "610384" })).resolves.toEqual({ status: true });
  });

  it("lets a parent replace a child pincode by id or username", async () => {
    const { pincodes, store } = service();
    await pincodes.create(parent.id, { pincode: "193746", userId: child.id });

    await expect(pincodes.update(parent.id, { pincode: "580264", userId: child.id })).resolves.toEqual({
      status: true,
      userId: child.id,
    });
    await expect(pincodes.update(parent.id, { pincode: "847201", username: "Kid.One" })).resolves.toEqual({
      status: true,
      userId: child.id,
    });
    expect(store.rows.find((row) => row.id === child.id)?.pincodeHash).toBe("hashed:847201");
  });

  it("lets a child replace their own pincode", async () => {
    const { pincodes, store } = service();
    await pincodes.create(child.id, { pincode: "274819" });

    await expect(pincodes.update(child.id, { pincode: "390157" })).resolves.toEqual({
      status: true,
      userId: child.id,
    });
    expect(store.rows.find((row) => row.id === child.id)?.pincodeHash).toBe("hashed:390157");
  });

  it("does not let a person update anyone else's pincode", async () => {
    const { pincodes } = service();
    await pincodes.create(stranger.id, { pincode: "482917" });
    await pincodes.create(parent.id, { pincode: "193746" });
    await pincodes.create(child.id, { pincode: "274819" });

    await expect(pincodes.update(parent.id, { pincode: "610384", userId: stranger.id })).rejects.toMatchObject({
      status: 403,
      code: "PINCODE_FORBIDDEN",
    });
    await expect(pincodes.update(child.id, { pincode: "610384", userId: parent.id })).rejects.toMatchObject({
      status: 403,
      code: "PINCODE_FORBIDDEN",
    });
    await expect(pincodes.update(stranger.id, { pincode: "610384", username: "kid.one" })).rejects.toMatchObject({
      status: 403,
      code: "PINCODE_FORBIDDEN",
    });
  });

  it("rejects an update when no pincode is set", async () => {
    const { pincodes } = service();
    await expect(pincodes.update(parent.id, { pincode: "482917" })).rejects.toMatchObject({
      status: 400,
      code: "PINCODE_NOT_SET",
    });
  });

  it("rejects a replacement that is not six digits", async () => {
    const { pincodes } = service();
    await pincodes.create(parent.id, { pincode: "482917" });
    await expect(pincodes.update(parent.id, { pincode: "12345" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REQUEST",
    });
  });

  it("clears a lock when the pincode is replaced", async () => {
    const { pincodes } = service();
    await pincodes.create(parent.id, { pincode: "482917" });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(pincodes.authenticate(parent.id, { pincode: "000000" })).rejects.toMatchObject({
        code: "INVALID_PINCODE",
      });
    }

    await expect(pincodes.update(parent.id, { pincode: "610384" })).resolves.toEqual({
      status: true,
      userId: parent.id,
    });
    await expect(pincodes.authenticate(parent.id, { pincode: "610384" })).resolves.toEqual({ status: true });
  });
});
