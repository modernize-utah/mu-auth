import { metric } from "@vercel/functions";
import { requireSessionActor } from "@/server/auth/require-session";
import { saveFactorSettings } from "@/server/auth/factor-store";

export async function PATCH(request: Request) {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  if (!actor.userId) {
    return Response.json({ error: "Sign in required" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { singleFactors?: unknown; secondFactor?: unknown } | null;
  if (!body) {
    return Response.json({ error: "Choose a sign-in method from the list." }, { status: 400 });
  }
  const saved = await saveFactorSettings(actor.userId, {
    singleFactors: body.singleFactors,
    secondFactor: body.secondFactor,
  });
  if (!saved.ok) {
    metric("auth_factor_update", 1, { outcome: saved.code });
    const status = saved.code === "AUTHENTICATOR_REQUIRED" ? 409 : 400;
    return Response.json({ error: saved.message, code: saved.code }, { status });
  }
  metric("auth_factor_update", 1, { outcome: "saved" });
  return Response.json({ factors: saved.settings, capabilities: saved.capabilities });
}
