import { appendExpiredAuthCookies } from "@/lib/embedded-session";
import { getAuth } from "@/server/auth/auth";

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

/** Ends the browser session and redirects with the auth cookies cleared. */
export async function signOutAndRedirect(request: Request, location: string) {
  await signOutPortalSession(request);
  const headers = new Headers({ location });
  appendExpiredAuthCookies(headers, process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL);
  return new Response(null, { status: 303, headers });
}
