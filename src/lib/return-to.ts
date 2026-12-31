const ALLOWED = ["/oauth/authorize", "/app", "/account", "/data-deletion", "/auth/continue"];

export function safeInternalPath(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\n\r]/.test(value)) {
    return null;
  }
  const path = value.split("?")[0] ?? "";
  const allowed = ALLOWED.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  return allowed ? value : null;
}
