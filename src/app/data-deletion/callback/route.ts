import { headers } from "next/headers";
import { getAuth } from "@/server/auth/auth";
import { readIdentity, readSessionAuth } from "@/server/auth/session-store";
import { hasDatabase } from "@/server/db/client";
import { HttpError } from "@/server/http/errors";
import { assertMayDeleteSelf } from "@/server/profile/account-overview";
import { requestDataDeletion } from "@/server/privacy/data-deletion";
import { createDeletionStore } from "@/server/privacy/deletion-store";

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }
  return origin === new URL(request.url).origin;
}

function statusUrl(request: Request, code: string): string {
  const configured = process.env.BETTER_AUTH_URL?.replace(/\/$/, "");
  const origin = configured || new URL(request.url).origin;
  const url = new URL("/data-deletion/status", origin);
  url.searchParams.set("code", code);
  return url.toString();
}

export async function POST(request: Request) {
  if (!hasDatabase() || !process.env.BETTER_AUTH_SECRET) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const form = await request.formData().catch(() => null);
  const signed = form?.get("signed_request");
  const signedRequest = typeof signed === "string" && signed.length > 0 ? signed : null;
  const redirect = !signedRequest && form?.get("response") === "redirect";

  let sessionUserId: string | null = null;
  if (!signedRequest) {
    const current = getAuth();
    const session = current ? await current.api.getSession({ headers: await headers() }) : null;
    sessionUserId = session?.user.id ?? null;
    if (session && sameOrigin(request)) {
      const [person, auth] = await Promise.all([readIdentity(session.user.id), readSessionAuth(session.session.id, session.user.id)]);
      try {
        assertMayDeleteSelf(person ?? { parentUserId: null }, auth?.authTime);
      } catch (error) {
        if (!(error instanceof HttpError)) throw error;
        return redirect
          ? Response.redirect(new URL("/account/delete", request.url), 303)
          : Response.json({ error: error.code }, { status: error.status });
      }
    }
  }

  const result = await requestDataDeletion(
    {
      signedRequest,
      sessionUserId,
      originAllowed: sameOrigin(request),
      confirmed: form?.get("confirm") === "yes",
      appSecret: process.env.FACEBOOK_CLIENT_SECRET ?? null,
      confirmationSecret: process.env.BETTER_AUTH_SECRET,
    },
    createDeletionStore(),
  );

  if (result.status !== 200) {
    if (redirect) {
      const back = new URL("/data-deletion", request.url);
      back.searchParams.set("error", result.error);
      return Response.redirect(back, 303);
    }
    return Response.json({ error: result.error }, { status: result.status });
  }

  const url = statusUrl(request, result.confirmationCode);
  if (redirect) {
    return Response.redirect(url, 303);
  }
  return Response.json({ url, confirmation_code: result.confirmationCode });
}
