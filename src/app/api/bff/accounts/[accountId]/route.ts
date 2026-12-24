import type { AccountResponse } from "@/lib/bff-types";
import { updateAccountSchema } from "@/server/accounts/schemas";
import { uploadAccountImage } from "@/server/files/blob-store";
import { withUploadMetric } from "@/server/files/upload-metric";
import { errorResponse, parseBody, withAccountActor } from "@/server/http/bff";

type Params = { accountId: string };

export const GET = withAccountActor<Params>(async ({ actor, accounts, params }) => {
  const account = await accounts.get(actor.userId, params.accountId);
  if (!account) {
    return errorResponse("Account not found", 404);
  }
  return Response.json({ account } satisfies AccountResponse);
});

export const PUT = withAccountActor<Params>(async ({ request, actor, accounts, params }) => {
  const { data, file } = await parseBody(request, updateAccountSchema);
  const account = await withUploadMetric(file, () =>
    accounts.update(actor.userId, params.accountId, {
      ...data,
      imageUrl: file ? null : data.imageUrl,
      resolveImageUrl: file ? () => uploadAccountImage(params.accountId, file) : undefined,
    }),
  );
  return Response.json({ account } satisfies AccountResponse);
});
