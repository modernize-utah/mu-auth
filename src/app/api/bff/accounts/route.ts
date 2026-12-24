import type { AccountResponse, AccountsResponse } from "@/lib/bff-types";
import { createAccountSchema } from "@/server/accounts/schemas";
import { uploadAccountImage } from "@/server/files/blob-store";
import { withUploadMetric } from "@/server/files/upload-metric";
import { parseBody, withAccountActor } from "@/server/http/bff";

export const GET = withAccountActor(async ({ actor, accounts }) => {
  return Response.json({ accounts: await accounts.list(actor.userId) } satisfies AccountsResponse);
});

export const POST = withAccountActor(async ({ request, actor, accounts }) => {
  const { data, file } = await parseBody(request, createAccountSchema);
  const account = await withUploadMetric(file, () =>
    accounts.create(actor.userId, {
      ...data,
      resolveImageUrl: file ? (accountId) => uploadAccountImage(accountId, file) : undefined,
    }),
  );
  return Response.json({ account } satisfies AccountResponse, { status: 201 });
});
