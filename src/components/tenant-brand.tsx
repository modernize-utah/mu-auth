import { headers } from "next/headers";
import { BrandStyle } from "@/components/brand-style";
import { getPublicBrand } from "@/server/composition";
import { tenantSlugFromHost } from "@/server/tenancy/tenant-id";

export async function TenantBrandStyle() {
  const headerList = await headers();
  const slug = tenantSlugFromHost(
    headerList.get("host") ?? "",
    process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost",
  );
  if (!slug) {
    return null;
  }

  let brand = null;
  try {
    brand = await getPublicBrand(slug);
  } catch {
    brand = null;
  }

  return brand ? <BrandStyle brand={brand} /> : null;
}
