export const SESSION_NOT_SAVED = "session";

export function authCookieAttributes(baseURL: string | undefined) {
  let embeddable = false;
  if (baseURL) {
    try {
      const url = new URL(baseURL);
      embeddable = url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1";
    } catch {
      embeddable = false;
    }
  }
  if (!embeddable) {
    return { sameSite: "lax" as const };
  }
  return { sameSite: "none" as const, secure: true, partitioned: true };
}

export function signInErrorMessage(code: string | null | undefined) {
  if (code === SESSION_NOT_SAVED) {
    return "Sign-in could not be saved in this browser. Allow cookies for this site, then try again.";
  }
  return null;
}

export function missingSessionSignInUrl(requestUrl: string, returnTo: string | null) {
  const signIn = new URL("/sign-in", requestUrl);
  if (returnTo) {
    signIn.searchParams.set("return_to", returnTo);
    const clientId = new URL(returnTo, requestUrl).searchParams.get("client_id");
    if (clientId) {
      signIn.searchParams.set("client_id", clientId);
    }
  }
  signIn.searchParams.set("error", SESSION_NOT_SAVED);
  return signIn;
}
