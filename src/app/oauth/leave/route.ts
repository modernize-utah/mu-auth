import { authCookieAttributes } from "@/lib/embedded-session";
import { safeInternalPath } from "@/lib/return-to";
import { getAuth } from "@/server/auth/auth";

const SESSION_COOKIES = ["better-auth.session_token", "better-auth.session_data", "better-auth.dont_remember"];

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

function expiredCookie(name: string, partitioned: boolean) {
  const attributes = authCookieAttributes(process.env.BETTER_AUTH_URL);
  const parts = [`${name}=`, "Max-Age=0", "Path=/", "HttpOnly"];
  if ("secure" in attributes && attributes.secure) {
    parts.push("Secure");
  }
  parts.push(`SameSite=${attributes.sameSite === "none" ? "None" : "Lax"}`);
  if (partitioned) {
    parts.push("Partitioned");
  }
  return parts.join("; ");
}

function clearSessionCookies(headers: Headers) {
  const partitioned = "partitioned" in authCookieAttributes(process.env.BETTER_AUTH_URL);
  for (const name of SESSION_COOKIES) {
    headers.append("set-cookie", expiredCookie(name, false));
    if (partitioned) {
      headers.append("set-cookie", expiredCookie(name, true));
    }
  }
}

async function signOutPortalSession(request: Request) {
  const current = getAuth();
  if (!current) {
    return;
  }
  const headers = new Headers({ "content-type": "application/json" });
  const cookie = request.headers.get("cookie");
  if (cookie) {
    headers.set("cookie", cookie);
  }
  headers.set("origin", request.headers.get("origin") ?? new URL(request.url).origin);
  await current.handler(
    new Request(new URL("/api/auth/sign-out", request.url), {
      method: "POST",
      headers,
      body: "{}",
    }),
  );
}

export async function POST(request: Request) {
  const form = await request.formData();
  const destination = leaveDestination(String(form.get("next") ?? ""));
  await signOutPortalSession(request);
  const headers = new Headers({ location: new URL(destination, request.url).toString() });
  clearSessionCookies(headers);
  return new Response(null, { status: 303, headers });
}
