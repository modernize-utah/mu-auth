import { contrastRatio, meetsTextContrast, parseBrandInput } from "@/lib/brand";
import { ValidationError } from "@/server/tenancy/errors";

describe("brand tokens", () => {
  it("accepts a high-contrast hex pair and normalizes it", () => {
    const brand = parseBrandInput({
      slug: "acme",
      name: "Acme",
      primary: "#18181B",
      foreground: "#fff",
      radius: "0.625rem",
      logoUrl: "https://cdn.example.com/logo.png",
    });
    expect(brand.primary).toBe("#18181b");
    expect(brand.foreground).toBe("#ffffff");
    expect(brand.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(meetsTextContrast(brand.foreground, brand.primary)).toBe(true);
  });

  it("rejects low contrast, unsafe CSS, and non-https logos", () => {
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1);
    expect(() =>
      parseBrandInput({
        slug: "acme",
        name: "Acme",
        primary: "#eeeeee",
        foreground: "#ffffff",
        radius: "0.625rem",
      }),
    ).toThrow(ValidationError);
    expect(() =>
      parseBrandInput({
        slug: "acme",
        name: "Acme",
        primary: "#000; } body { background: red",
        foreground: "#fff",
        radius: "0.625rem",
      }),
    ).toThrow(ValidationError);
    expect(() =>
      parseBrandInput({
        slug: "acme",
        name: "Acme",
        primary: "#18181b",
        foreground: "#fafafa",
        radius: "0.625rem",
        logoUrl: "javascript:alert(1)",
      }),
    ).toThrow(ValidationError);
  });
});
