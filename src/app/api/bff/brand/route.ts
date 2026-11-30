import { parseBrandInput, type TenantBrand } from "@/lib/brand";
import { requireSessionActor } from "@/server/auth/require-session";
import { getBrand, saveBrand } from "@/server/composition";
import { ValidationError } from "@/server/tenancy/errors";

export async function GET() {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const brand = await getBrand(actor.tenantId);
  return Response.json({ brand });
}

export async function PUT(request: Request) {
  const actor = await requireSessionActor();
  if (actor instanceof Response) {
    return actor;
  }
  const body = (await request.json().catch(() => null)) as Partial<TenantBrand> | null;
  if (!body) {
    return Response.json({ error: "invalid request" }, { status: 400 });
  }
  try {
    const brand = parseBrandInput({
      slug: body.slug ?? "",
      name: body.name ?? "",
      primary: body.primary ?? "",
      foreground: body.foreground ?? "",
      logoUrl: body.logoUrl,
      radius: body.radius ?? "",
    });
    const saved = await saveBrand(actor.tenantId, brand);
    return Response.json({ brand: saved });
  } catch (error) {
    if (error instanceof ValidationError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
