import { metric } from "@vercel/functions";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { identityNeedsDetails } from "@/lib/identity";
import { isAuthenticator } from "@/lib/providers";
import { safeInternalPath } from "@/lib/return-to";
import { getPrisma } from "@/server/db/client";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const authenticator = url.searchParams.get("authenticator");
  const destination = safeInternalPath(url.searchParams.get("return_to")) ?? "/app";
  const current = getAuth();
  if (!current) {
    metric("auth.continue", 1, { outcome: "unconfigured" });
    return NextResponse.redirect(new URL("/sign-in", url));
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
    metric("auth.continue", 1, { outcome: "signed_out" });
    const signIn = new URL("/sign-in", url);
    if (safeInternalPath(url.searchParams.get("return_to"))) {
      signIn.searchParams.set("return_to", url.searchParams.get("return_to") ?? "");
    }
    return NextResponse.redirect(signIn);
  }
  if (authenticator && isAuthenticator(authenticator)) {
    await getPrisma().session.updateMany({
      where: { id: session.session.id, userId: session.user.id },
      data: { authenticator },
    });
  }
  const person = await getPrisma().user.findFirst({
    where: { id: session.user.id },
    select: { name: true, username: true },
  });
  if (person && identityNeedsDetails(person)) {
    const finish = new URL("/auth/finish", url);
    if (authenticator && isAuthenticator(authenticator)) {
      finish.searchParams.set("authenticator", authenticator);
    }
    const returnTo = safeInternalPath(url.searchParams.get("return_to"));
    if (returnTo) {
      finish.searchParams.set("return_to", returnTo);
    }
    metric("auth.continue", 1, { outcome: "needs_details" });
    return NextResponse.redirect(finish);
  }
  metric("auth.continue", 1, { outcome: "complete" });
  return NextResponse.redirect(new URL(destination, url));
}
