import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { isAuthenticator } from "@/lib/providers";
import { safeInternalPath } from "@/lib/return-to";
import { getPrisma } from "@/server/db/client";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const authenticator = url.searchParams.get("authenticator");
  const destination = safeInternalPath(url.searchParams.get("return_to")) ?? "/app";
  const current = getAuth();
  if (!current) {
    return NextResponse.redirect(new URL("/sign-in", url));
  }
  const session = await current.api.getSession({ headers: await headers() });
  if (!session) {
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
  return NextResponse.redirect(new URL(destination, url));
}
