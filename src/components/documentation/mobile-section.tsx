import Link from "next/link";
import { CodeBlock, DocTable } from "@/components/documentation/doc-primitives";

const swiftDirect = `import AuthenticationServices
import CryptoKit

func base64url(_ data: Data) -> String {
    data.base64EncodedString()
        .replacingOccurrences(of: "+", with: "-")
        .replacingOccurrences(of: "/", with: "_")
        .replacingOccurrences(of: "=", with: "")
}
func randomToken() -> String {
    base64url(Data((0..<32).map { _ in UInt8.random(in: .min ... .max) }))
}

let issuer = "https://mu-auth.org"
let clientId = "muc_m_your_mobile_client"
let redirectUri = "org.example.app:/callback"

@MainActor
func signIn() async throws -> [String: Any] {
    let verifier = randomToken(), state = randomToken(), nonce = randomToken()
    var url = URLComponents(string: issuer + "/oauth/authorize")!
    url.queryItems = [
        .init(name: "response_type", value: "code"),
        .init(name: "client_id", value: clientId),
        .init(name: "redirect_uri", value: redirectUri),
        .init(name: "code_challenge", value: base64url(Data(SHA256.hash(data: Data(verifier.utf8))))),
        .init(name: "code_challenge_method", value: "S256"),
        .init(name: "state", value: state),
        .init(name: "nonce", value: nonce),
        .init(name: "scope", value: "openid profile email"),
    ]

    let callback = try await openSystemBrowser(url.url!, scheme: "org.example.app")
    let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
    func value(_ name: String) -> String? { items.first { $0.name == name }?.value }
    guard value("state") == state, value("iss") == issuer, let code = value("code") else {
        throw AuthError.rejected(value("error"))
    }

    var form = URLComponents()
    form.queryItems = [
        .init(name: "grant_type", value: "authorization_code"),
        .init(name: "code", value: code),
        .init(name: "redirect_uri", value: redirectUri),
        .init(name: "client_id", value: clientId),
        .init(name: "code_verifier", value: verifier),
    ]
    var request = URLRequest(url: URL(string: issuer + "/oauth/token")!)
    request.httpMethod = "POST"
    request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
    request.httpBody = Data(form.percentEncodedQuery!.utf8)
    let (data, _) = try await URLSession.shared.data(for: request)
    // Verify id_token against /.well-known/jwks.json and check iss, aud, exp, and nonce.
    return try JSONSerialization.jsonObject(with: data) as! [String: Any]
}

@MainActor
func openSystemBrowser(_ url: URL, scheme: String) async throws -> URL {
    try await withCheckedThrowingContinuation { continuation in
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { callback, error in
            if let callback { continuation.resume(returning: callback) }
            else { continuation.resume(throwing: error ?? AuthError.cancelled) }
        }
        session.presentationContextProvider = presenter
        activeSession = session // Keep a strong reference until it finishes.
        session.start()
    }
}`;

const expoDirect = `import { useState } from "react";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import * as Crypto from "expo-crypto";

WebBrowser.maybeCompleteAuthSession();
const issuer = "https://mu-auth.org";

export function useSignIn() {
  const discovery = AuthSession.useAutoDiscovery(issuer);
  const redirectUri = "org.example.app:/callback";
  const clientId = "muc_m_your_mobile_client";
  const [nonce] = useState(() => Crypto.randomUUID());
  const [request, , promptAsync] = AuthSession.useAuthRequest(
    { clientId, redirectUri, scopes: ["openid", "profile", "email"], usePKCE: true, extraParams: { nonce } },
    discovery,
  );

  return async function signIn() {
    const result = await promptAsync();
    if (result.type !== "success" || !discovery || !request?.codeVerifier) return null;
    if (result.params.iss !== issuer) throw new Error("Unexpected issuer");
    return AuthSession.exchangeCodeAsync(
      { clientId, redirectUri, code: result.params.code, extraParams: { code_verifier: request.codeVerifier } },
      discovery,
    );
  };
}`;

const backendFlow = `// 1. The app creates its own PKCE pair for your backend and opens:
//    https://api.example.org/mobile/login?challenge=APP_CHALLENGE&state=APP_STATE

// 2. Your backend stores APP_CHALLENGE and redirects to mu-auth with its confidential client:
url.searchParams.set("platform", "ios"); // Applies the iOS login rules to this request.

// 3. Your backend exchanges the mu-auth code, then redirects to the app with a one-time code:
//    org.example.app:/callback?code=ONE_TIME_CODE&state=APP_STATE

// 4. The app trades that code for your own session:
// Swift
let callback = try await openSystemBrowser(backendLoginURL, scheme: "org.example.app")
let session = try await api.exchange(code: code(from: callback), verifier: appVerifier)

// Expo
const result = await WebBrowser.openAuthSessionAsync(backendLoginUrl, "org.example.app:/callback");
if (result.type === "success") {
  const { code, state } = Object.fromEntries(new URL(result.url).searchParams);
  if (state !== appState) throw new Error("State mismatch");
  await api.post("/mobile/token", { code, verifier: appVerifier });
}`;

const swiftKeychain = `import LocalAuthentication
import Security

let item: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "org.example.app",
    kSecAttrAccount as String: "refresh-token",
]

func saveRefreshToken(_ token: String) throws {
    guard let access = SecAccessControlCreateWithFlags(
        nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, nil
    ) else { throw AuthError.keychain }
    SecItemDelete(item as CFDictionary)
    var add = item
    add[kSecValueData as String] = Data(token.utf8)
    add[kSecAttrAccessControl as String] = access
    guard SecItemAdd(add as CFDictionary, nil) == errSecSuccess else { throw AuthError.keychain }
}

// Call off the main thread. Reading shows the Face ID or Touch ID prompt.
func unlockRefreshToken() -> String? {
    let context = LAContext()
    context.localizedReason = "Unlock your account"
    context.localizedFallbackTitle = "Use another way"
    guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) else { return nil }
    var query = item
    query[kSecReturnData as String] = true
    query[kSecUseAuthenticationContext as String] = context
    var result: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
          let data = result as? Data else { return nil } // Fall back to a PIN or full sign-in.
    return String(data: data, encoding: .utf8)
}`;

const expoKeychain = `import * as SecureStore from "expo-secure-store";

const options = {
  requireAuthentication: true,
  authenticationPrompt: "Unlock your account",
  keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
};

export const saveRefreshToken = (token: string) => SecureStore.setItemAsync("refresh-token", token, options);

export async function unlockRefreshToken() {
  if (!SecureStore.canUseBiometricAuthentication()) return null;
  try {
    return await SecureStore.getItemAsync("refresh-token", options);
  } catch {
    return null; // Fall back to a PIN or full sign-in.
  }
}

// app.json: ["expo-secure-store", { "faceIDPermission": "Use Face ID to unlock your account." }]`;

const webhook = `import { createHmac, timingSafeEqual } from "node:crypto";

export async function POST(request: Request) {
  const body = await request.text();
  const [, t, v1] = /^t=(\\d+),v1=([0-9a-f]{64})$/.exec(request.headers.get("mu-auth-signature") ?? "") ?? [];
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 300) return new Response(null, { status: 401 });
  const expected = createHmac("sha256", process.env.MU_AUTH_WEBHOOK_SECRET!).update(t + "." + body).digest();
  if (!timingSafeEqual(expected, Buffer.from(v1, "hex"))) return new Response(null, { status: 401 });

  const event = JSON.parse(body); // { id, type, account_id, sub, created }
  await deleteUserData(event.sub); // Make this idempotent. Events can arrive more than once.
  return new Response(null, { status: 204 });
}`;

export function MobileSection() {
  return (
    <>
      <p>
        Mobile apps open this portal in the system browser: <code>ASWebAuthenticationSession</code> on iOS and
        Custom Tabs on Android. Do not load sign-in in an embedded web view, where passkeys and social providers
        do not work reliably. Face ID and Touch ID unlock happen inside your app.
      </p>

      <h3>Choose how to connect</h3>
      <ul>
        <li>
          <strong>Direct.</strong> Open your application&apos;s Mobile settings and turn on Direct mobile sign-in.
          You get a second client id with no secret. It shares the same <code>account_id</code> and <code>sub</code>{" "}
          as your web client, and neither client can use the other&apos;s codes or tokens.
        </li>
        <li>
          <strong>Through your backend.</strong> Your server keeps its confidential client and gives the app your
          own session. Never put a client secret in an app.
        </li>
      </ul>
      <p>
        A mobile callback is an https Universal Link or App Link on an approved domain, or a private scheme in
        reverse domain order such as <code>org.example.app:/callback</code>. Prefer https. Expo Go&apos;s{" "}
        <code>exp://</code> links are not accepted, so test with a development build.
      </p>

      <h3>Sign in directly</h3>
      <CodeBlock label="Swift sign-in with PKCE">{swiftDirect}</CodeBlock>
      <CodeBlock label="Expo sign-in with PKCE">{expoDirect}</CodeBlock>
      <p>
        Always compare <code>state</code> and check that <code>iss</code> equals the issuer. Cancelling returns{" "}
        <code>error=access_denied</code>. Set <code>prefersEphemeralWebBrowserSession</code> only if you do not
        want to share the browser&apos;s existing sign-in.
      </p>

      <h3>Sign in through your backend</h3>
      <CodeBlock label="Backend-brokered mobile sign-in">{backendFlow}</CodeBlock>
      <p>
        Bind the one-time code to the app with PKCE, because another app can claim the same private scheme.
      </p>

      <h3>Control the sign-in</h3>
      <DocTable caption="Optional authorization parameters">
        <thead>
          <tr>
            <th scope="col">Parameter</th>
            <th scope="col">Effect</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["prompt=login", "Requires a fresh sign-in."],
            ["prompt=create", "Opens sign-up when nobody is signed in."],
            ["max_age", "Requires a sign-in within this many seconds. Check auth_time in the token."],
            ["login_hint", "Fills in the email address."],
            ["acr_values=urn:mu-auth:acr:mfa", "Requires a passkey with user verification, or a password and a second step. Check acr in the token."],
            ["platform=ios", "Applies the iOS login rules to a request from a backend client."],
          ].map(([name, effect]) => (
            <tr key={name}>
              <th scope="row">
                <code>{name}</code>
              </th>
              <td>{effect}</td>
            </tr>
          ))}
        </tbody>
      </DocTable>

      <h3>Tokens for direct clients</h3>
      <ul>
        <li>
          ID tokens are signed with RS256. Verify them with <code>/.well-known/jwks.json</code>. Access tokens are
          for this portal, so your own API should call <code>/oauth/userinfo</code> and check{" "}
          <code>account_id</code>.
        </li>
        <li>
          <code>name</code> needs the <code>profile</code> scope. <code>email</code> and <code>email_verified</code>{" "}
          need <code>email</code>. <code>amr</code>, <code>auth_time</code>, and <code>child_account</code> are
          always included.
        </li>
        <li>Access tokens last 15 minutes. Keep them in memory.</li>
        <li>
          Each refresh rotates the refresh token and extends the session to 30 days, up to 90 days in total. Save
          the new token before using it, and run one refresh at a time. Retrying the old token within 30 seconds
          returns the same new one. Later reuse ends the session.
        </li>
        <li>
          The password, PIN, username, and child-account APIs need the <code>account</code> scope, which the owner
          enables with Allow account management.
        </li>
        <li>
          To sign out, revoke the refresh token. To also end the browser session, open{" "}
          <code>/oauth/logout?client_id=…&amp;post_logout_redirect_uri=…&amp;state=…</code>.
        </li>
      </ul>

      <h3>Store tokens and unlock with Face ID</h3>
      <p>
        Keep the refresh token in the Keychain or Android Keystore. Add <code>NSFaceIDUsageDescription</code> to
        Info.plist. Make biometric unlock optional, offer it after the first sign-in, and let people turn it off.
        When it fails or is unavailable, fall back to a PIN or a full sign-in.
      </p>
      <CodeBlock label="Swift Keychain storage with biometrics">{swiftKeychain}</CodeBlock>
      <CodeBlock label="Expo secure storage with biometrics">{expoKeychain}</CodeBlock>
      <p>
        App Review Guideline 2.5.13 requires another method for users under 13. When <code>child_account</code> is
        true, default to a PIN or full sign-in. A PIN can unlock a token your app holds, or your backend can check
        it with <code>/api/auth/authenticate-pincode</code>. For sensitive actions, send <code>max_age=0</code> to
        require a full sign-in.
      </p>

      <h3>Manage and delete accounts</h3>
      <p>
        Open <code>/account</code>, <code>/account/security</code>, <code>/account/providers</code>, or{" "}
        <code>/account/delete</code> in the system browser with <code>client_id</code>, a registered{" "}
        <code>redirect_uri</code>, and <code>state</code>. The callback receives{" "}
        <code>account_event=account_disconnected</code> or <code>account_event=account_deleted</code>. Use that
        only to clear local state. Delete server data when the webhook arrives.
      </p>
      <p>
        Disconnecting ends all of that person&apos;s sessions for your app. Deleting the shared identity needs a
        sign-in from the last 10 minutes and removes it everywhere. Children are asked to contact their parent.
        Your app deletes its own data.
      </p>
      <p>
        Add an https deletion webhook on an approved domain in Mobile settings. It receives{" "}
        <code>account.disconnected</code> and <code>account.deleted</code>. Failed deliveries are retried with
        increasing delays.
      </p>
      <CodeBlock label="Verify a deletion webhook">{webhook}</CodeBlock>

      <h3>App Review checklist</h3>
      <ul>
        <li>
          Guideline 4.8: direct mobile clients always use the iOS login rules. Backends turn them on in Mobile
          settings or send <code>platform=ios</code>. Sign in with Apple is shown first, and other providers are
          hidden if it is unavailable.
        </li>
        <li>Hide all social login for Kids Category apps.</li>
        <li>Do not ask for a name or email after Sign in with Apple, and accept private relay addresses.</li>
        <li>
          Guideline 5.1.1(v): put an easy-to-find Delete account action in the app that leads to deletion of your
          data.
        </li>
        <li>
          Guideline 5.1.1(i): link your privacy policy in the app and in App Store Connect. This portal&apos;s
          policy is at <Link href="/privacy">/privacy</Link>.
        </li>
        <li>
          Guideline 2.1: give reviewers a demo account that signs in with only an email and password. Turn off any
          second step and fill the account with sample data.
        </li>
        <li>Keep biometrics optional and provide a fallback.</li>
        <li>Test every sign-in method, Hide My Email, and deletion on a real iPhone before submitting.</li>
      </ul>
    </>
  );
}
