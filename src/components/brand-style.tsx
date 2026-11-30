import { parseBrandInput, type TenantBrand } from "@/lib/brand";

export function BrandStyle({ brand }: { brand: TenantBrand }) {
  let safe: TenantBrand;
  try {
    safe = parseBrandInput(brand);
  } catch {
    return null;
  }

  const css = `:root,:root.dark{--primary:${safe.primary};--primary-foreground:${safe.foreground};--ring:${safe.primary};--radius:${safe.radius};}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
