import { providerConnectionLabel } from "@/lib/auth-providers";
import type { DirectoryResponse } from "@/lib/bff-types";
import { listAccountMembers } from "@/server/accounts/account-members";
import { errorResponse, withAccountActor } from "@/server/http/bff";

export const GET = withAccountActor(async ({ actor, accounts }) => {
  const account = await accounts.get(actor.userId, actor.tenantId);
  if (!account) {
    return errorResponse("Account not found", 404);
  }
  const members = await listAccountMembers(account.id);
  return Response.json({
    account: { id: account.id, title: account.title },
    users: members.map((member) => ({
      ...member,
      connections: member.connections.map((providerId) => ({ providerId, label: providerConnectionLabel(providerId) })),
    })),
  } satisfies DirectoryResponse);
});
