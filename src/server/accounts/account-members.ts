import "server-only";
import { getPrisma } from "@/server/db/client";
import { withScope } from "@/server/db/scoped";

export async function listAccountMembers(accountId: string) {
  const memberships = await withScope({ type: "tenant", tenantId: accountId }, async (db) => {
    return db.membership.findMany();
  });
  const userIds = memberships.flatMap((row) => (row.userId ? [row.userId] : []));
  const [users, connections] = await Promise.all([
    getPrisma().user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, email: true, username: true, image: true },
    }),
    getPrisma().account.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, providerId: true },
    }),
  ]);
  return memberships.flatMap((membership) => {
    const person = users.find((user) => user.id === membership.userId);
    if (!person || !membership.userId) {
      return [];
    }
    return [
      {
        userId: person.id,
        name: person.name,
        email: person.email,
        username: person.username,
        image: person.image,
        role: membership.role ?? "member",
        connections: connections
          .filter((connection) => connection.userId === person.id)
          .map((connection) => connection.providerId),
      },
    ];
  });
}
