import { metric } from "@vercel/functions";
import type { FactorsResponse } from "@/lib/bff-types";
import { saveFactorSettings } from "@/server/auth/factor-store";
import { factorSettingsSchema } from "@/server/auth/schemas";
import { errorResponse, parseBody, withSessionActor } from "@/server/http/bff";

export const PATCH = withSessionActor(async ({ request, actor }) => {
  const { data } = await parseBody(request, factorSettingsSchema);
  const saved = await saveFactorSettings(actor.userId, data);
  metric("auth_factor_update", 1, { outcome: saved.ok ? "saved" : saved.code });
  if (!saved.ok) {
    return errorResponse(saved.message, saved.code === "AUTHENTICATOR_REQUIRED" ? 409 : 400, saved.code);
  }
  return Response.json({ factors: saved.settings, capabilities: saved.capabilities } satisfies FactorsResponse);
});
