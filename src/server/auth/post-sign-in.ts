import { isRecentSignIn } from "@/lib/auth-strength";
import { identityNeedsDetails, isPlaceholderEmail } from "@/lib/identity";
import { restrictedChildMustUseChildSignIn } from "@/server/auth/child-accounts";

export type PostSignInPerson = {
  name: string;
  email: string;
  emailVerified: boolean;
  parentUserId: string | null;
  allowOauth: boolean;
  factorPasskey: boolean;
  _count: { passkeys: number };
};

export type PostSignInAuth = { authenticator: string | null; authTime: Date | null } | null;

export function needsName(person: { name: string }, auth: PostSignInAuth) {
  return auth?.authenticator !== "apple" && identityNeedsDetails(person);
}

export function setupOffers(person: PostSignInPerson, auth: PostSignInAuth) {
  const restricted = restrictedChildMustUseChildSignIn(person);
  return {
    verifyEmail: !person.emailVerified && !isPlaceholderEmail(person.email),
    addPasskey:
      !restricted &&
      person._count.passkeys === 0 &&
      auth?.authenticator !== "passkey" &&
      isRecentSignIn(auth?.authTime),
  };
}

export function postSignInPath(person: PostSignInPerson | null, auth: PostSignInAuth, returnTo: string | null, skipped: boolean) {
  const destination = returnTo ?? "/app";
  if (!person) {
    return destination;
  }
  const query = returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : "";
  if (needsName(person, auth)) {
    return `/auth/finish${query}`;
  }
  const offers = setupOffers(person, auth);
  const managing = destination.startsWith("/account") || destination.startsWith("/data-deletion");
  if (!skipped && !managing && (offers.verifyEmail || offers.addPasskey)) {
    return `/auth/setup${query}`;
  }
  return destination;
}
