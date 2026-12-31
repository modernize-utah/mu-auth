import { safeInternalPath } from "@/lib/return-to";
import { signOutAndRedirect } from "@/server/auth/browser-sign-out";

/**
 * Accepts the portal home or a sign-in URL whose return path stays inside this app.
 */
export function leaveDestination(value: string) {
  if (value === "/") {
    return "/";
  }
  if (!value.startsWith("/sign-in") || value.startsWith("//") || value.includes("\\") || /[\n\r]/.test(value)) {
    return "/";
  }
  const url = new URL(value, "http://localhost");
  if (url.pathname !== "/sign-in") {
    return "/";
  }
  const returnTo = url.searchParams.get("return_to");
  if (returnTo && !safeInternalPath(returnTo)) {
    return "/";
  }
  return `${url.pathname}${url.search}`;
}

export async function POST(request: Request) {
  const form = await request.formData();
  const destination = leaveDestination(String(form.get("next") ?? ""));
  return signOutAndRedirect(request, new URL(destination, request.url).toString());
}
