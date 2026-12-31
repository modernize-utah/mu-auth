import { mobileSettingsSchema } from "@/server/accounts/mobile-settings";
import { getMobileSettingsService } from "@/server/accounts/runtime";
import { parseBody, withAccountActor } from "@/server/http/bff";

type Params = { accountId: string };

export const GET = withAccountActor<Params>(async ({ actor, accounts, params }) =>
  Response.json(await getMobileSettingsService(accounts).get(actor.userId, params.accountId)),
);

export const PUT = withAccountActor<Params>(async ({ request, actor, accounts, params }) => {
  const { data } = await parseBody(request, mobileSettingsSchema);
  return Response.json(await getMobileSettingsService(accounts).update(actor.userId, params.accountId, data));
});
