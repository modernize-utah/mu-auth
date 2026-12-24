import { passkeySignUpContext } from "@/lib/passkey-signup";
import {
  PASSKEY_EMAIL_TAKEN,
  PASSKEY_SIGN_IN_AGAIN,
  createPasskeyRegistrationUser,
  passkeyRelyingParty,
  readPasskeySignUpContext,
  resolvePasskeyRegistration,
} from "@/server/auth/passkey-signup";

describe("passkey sign-up", () => {
  it("keeps production passkeys on mu-auth.org", () => {
    expect(passkeyRelyingParty("https://mu-auth.org")).toEqual({
      rpID: "mu-auth.org",
      origin: ["https://mu-auth.org", "https://www.mu-auth.org"],
    });
    expect(passkeyRelyingParty("https://www.mu-auth.org").rpID).toBe("mu-auth.org");
    expect(passkeyRelyingParty("http://localhost:3000")).toEqual({
      rpID: "localhost",
      origin: "http://localhost:3000",
    });
  });

  it("rejects an email that already belongs to someone", async () => {
    const context = passkeySignUpContext("Ada Lovelace", "Ada@Example.com");
    expect(readPasskeySignUpContext(context)).toEqual({
      ok: true,
      details: { name: "Ada Lovelace", email: "ada@example.com" },
    });
    const findUserByEmail = jest.fn().mockResolvedValue({ id: "user_existing" });

    await expect(
      resolvePasskeyRegistration({
        context,
        sessionUser: null,
        findUserByEmail,
      }),
    ).rejects.toMatchObject({ message: PASSKEY_EMAIL_TAKEN });
    expect(findUserByEmail).toHaveBeenCalledWith("ada@example.com");
  });

  it("creates the user when the passkey is verified", async () => {
    const context = passkeySignUpContext("Ada Lovelace", "ada@example.com");
    const findUserByEmail = jest.fn().mockResolvedValue(null);
    const resolved = await resolvePasskeyRegistration({
      context,
      sessionUser: null,
      findUserByEmail,
    });
    const createUser = jest.fn().mockResolvedValue({ id: resolved.id });

    await createPasskeyRegistrationUser({
      context,
      userId: resolved.id,
      sessionUserId: null,
      findUserByEmail,
      createUser,
    });

    expect(createUser).toHaveBeenCalledWith({
      id: resolved.id,
      name: "Ada Lovelace",
      email: "ada@example.com",
      emailVerified: false,
    });
  });

  it("keeps a signed-in person on their existing account", async () => {
    const createUser = jest.fn();
    const resolved = await resolvePasskeyRegistration({
      context: null,
      sessionUser: { id: "user_1", email: "ada@example.com", name: "Ada" },
      findUserByEmail: jest.fn(),
    });

    expect(resolved.id).toBe("user_1");
    await createPasskeyRegistrationUser({
      context: null,
      userId: resolved.id,
      sessionUserId: "user_1",
      findUserByEmail: jest.fn(),
      createUser,
    });
    expect(createUser).not.toHaveBeenCalled();
  });

  it("asks a signed-out profile to sign in again", async () => {
    await expect(
      resolvePasskeyRegistration({
        context: null,
        sessionUser: null,
        findUserByEmail: jest.fn(),
      }),
    ).rejects.toMatchObject({ message: PASSKEY_SIGN_IN_AGAIN });
  });
});
