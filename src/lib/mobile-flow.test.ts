import { clientIdFromPath, readCookie } from "@/lib/auth-flow";
import { authorizePath, nestedAuthorizeFields, readAuthorizeFields, sharedClaims } from "@/lib/authorize-params";
import { signInErrorMessage } from "@/lib/embedded-session";
import { hostedPath, hostedSection, readHostedContext, withAccountEvent } from "@/lib/hosted-account";
import { isAppleRelayEmail } from "@/lib/identity";

const path = authorizePath(readAuthorizeFields((name) => ({ client_id: "muc_1", prompt: "login" })[name]));

it("carries authorize parameters through return paths", () => {
  expect(path).not.toContain("max_age");
  const nested = `/account/security?return_to=${encodeURIComponent(path)}`;
  expect(nestedAuthorizeFields(nested)?.prompt).toBe("login");
  expect(nestedAuthorizeFields("/app")).toBeNull();
  expect(clientIdFromPath(nested)).toBe("muc_1");
  expect(clientIdFromPath(null)).toBeNull();
  expect(readCookie("a=1; b=2", "b")).toBe("2");
  expect(readCookie(null, "b")).toBeNull();
  expect(sharedClaims("openid account", true)).toHaveLength(3);
  expect(sharedClaims("openid", false)).toContain("Your name");
  expect(signInErrorMessage("account_not_linked")).toContain("profile");
  expect(signInErrorMessage("weird")).toContain("did not finish");
  expect(isAppleRelayEmail("x@privaterelay.appleid.com")).toBe(true);
});

it("keeps hosted account context", () => {
  expect(hostedSection(undefined)?.id).toBe("overview");
  expect(hostedSection(["delete"])?.id).toBe("delete");
  expect(hostedSection(["nope"])).toBeNull();
  const context = readHostedContext({ client_id: "c", redirect_uri: "org.a.b:/cb", return_to: "/app" });
  expect(context.returnTo).toBeNull();
  expect(hostedPath("/account", context)).toBe("/account?client_id=c&redirect_uri=org.a.b%3A%2Fcb");
  expect(hostedPath("/account", readHostedContext({}))).toBe("/account");
  expect(withAccountEvent("org.a.b:/cb?state=s", "account_deleted")).toBe("org.a.b:/cb?state=s&account_event=account_deleted");
  expect(withAccountEvent(null, "account_deleted")).toBeNull();
});
