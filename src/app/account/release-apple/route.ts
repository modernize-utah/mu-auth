import { leaveDestination } from "@/app/oauth/leave/route";
import { isAppleRelayEmail } from "@/lib/identity";
import { signOutAndRedirect } from "@/server/auth/browser-sign-out";
import { readLiveSession, releaseUnusedAppleIdentity } from "@/server/profile/account-overview-runtime";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return new Response("Forbidden", { status: 403 });
  }
  const form = await request.formData();
  const destination = leaveDestination(String(form.get("next") ?? ""));
  const session = await readLiveSession();
  if (session && isAppleRelayEmail(session.email)) {
    await releaseUnusedAppleIdentity(session.userId);
  }
  return signOutAndRedirect(request, new URL(destination, request.url).toString());
}
