import { getAccountService } from "@/server/accounts/runtime";
import { requireSessionActor } from "@/server/auth/require-session";
import { listAccountMembers } from "@/server/oauth/oauth-repository";
import { providerConnectionLabel } from "@/lib/providers";
import { TenantScopeError } from "@/server/tenancy/errors";

export async function GET() {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const accounts = getAccountService();
  if (!accounts || !actor.userId) {
    return Response.json({ error: "database is not configured" }, { status: 503 });
  }
  const account = await accounts.get(actor.userId, actor.tenantId);
  if (!account) {
    return Response.json({ error: "Account not found" }, { status: 404 });
  }
  try {
    const members = await listAccountMembers(account.id);
    return Response.json({
      account: { id: account.id, title: account.title },
      users: members.map((member) => ({
        ...member,
        connections: member.connections.map((providerId) => ({
          providerId,
          label: providerConnectionLabel(providerId),
        })),
      })),
    });
  } catch (error) {
    if (error instanceof TenantScopeError) {
      return Response.json({ error: "Account not found" }, { status: 404 });
    }
    throw error;
  }
}
