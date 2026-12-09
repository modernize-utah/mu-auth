import { readPrismaProfile } from "@/lib/prisma-profile";

describe("prisma profile", () => {
  it("reads the signed-in person from the management API", () => {
    expect(
      readPrismaProfile({
        data: { user: { id: "user_1", email: "ada@example.com", name: "Ada" } },
      }),
    ).toEqual({ id: "user_1", email: "ada@example.com", name: "Ada", emailVerified: false });
  });

  it("uses the email when Prisma does not send a name", () => {
    expect(readPrismaProfile({ data: { user: { id: "user_1", email: "ada@example.com", name: null } } })?.name).toBe(
      "ada@example.com",
    );
  });

  it("rejects a profile without an id or email", () => {
    expect(readPrismaProfile({ data: { user: { email: "ada@example.com" } } })).toBeNull();
    expect(readPrismaProfile({})).toBeNull();
  });
});
