import { ValidationError } from "@/server/tenancy/errors";
import { assertTenantSlug } from "@/server/tenancy/tenant-id";

export type TenantBrand = {
  slug: string;
  name: string;
  primary: string;
  foreground: string;
  logoUrl: string | null;
  radius: string;
};

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const RADIUS = /^(?:0|[0-9](?:\.[0-9]+)?)rem$/;

export function normalizeHex(value: string): string | null {
  const match = HEX.exec(value.trim());
  if (!match) {
    return null;
  }
  const hex = match[0].slice(1);
  const full = hex.length === 3 ? hex.split("").map((channel) => channel + channel).join("") : hex;
  return `#${full.toLowerCase()}`;
}

export function sanitizeRadius(value: string): string | null {
  const radius = value.trim();
  if (!RADIUS.test(radius)) {
    return null;
  }
  const amount = Number.parseFloat(radius);
  if (amount > 2) {
    return null;
  }
  return radius;
}

export function sanitizeLogoUrl(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function channel(value: number): number {
  const scale = value / 255;
  return scale <= 0.03928 ? scale / 12.92 : ((scale + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    return 0;
  }
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const first = luminance(foreground);
  const second = luminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

export function meetsTextContrast(foreground: string, background: string): boolean {
  return contrastRatio(foreground, background) >= 4.5;
}

export function parseBrandInput(input: {
  slug: string;
  name: string;
  primary: string;
  foreground: string;
  logoUrl?: string | null;
  radius: string;
}): TenantBrand {
  assertTenantSlug(input.slug);
  const name = input.name.trim();
  const primary = normalizeHex(input.primary);
  const foreground = normalizeHex(input.foreground);
  const radius = sanitizeRadius(input.radius);
  if (!name || name.length > 80) {
    throw new ValidationError("Brand name is required");
  }
  if (!primary || !foreground) {
    throw new ValidationError("Brand colors must be hex values");
  }
  if (!radius) {
    throw new ValidationError("Radius must be a rem value up to 2rem");
  }
  if (!meetsTextContrast(foreground, primary)) {
    throw new ValidationError("Brand colors do not meet WCAG AA contrast for text");
  }
  const logoUrl = sanitizeLogoUrl(input.logoUrl);
  if (input.logoUrl && !logoUrl) {
    throw new ValidationError("Logo URL must be an https URL");
  }
  return { slug: input.slug, name, primary, foreground, logoUrl, radius };
}
