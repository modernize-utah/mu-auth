import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { PublicFooter } from "@/components/layout/legal-article";
import { PublicFrameFallback, PublicHeader } from "@/components/layout/public-header";
import { readPublicSession } from "@/server/auth/public-session";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "How to sign in with Modernize Utah, register an application, complete the OAuth 2.1 authorization-code flow, and embed sign-in in an iframe.",
};

const sections = [
  { id: "sign-in", title: "Sign in" },
  { id: "register", title: "Register an application" },
  { id: "authorize", title: "Send someone to sign in" },
  { id: "embed", title: "Embed sign-in" },
  { id: "exchange", title: "Exchange the code" },
  { id: "profile", title: "Read the profile" },
  { id: "refresh", title: "Refresh and revoke" },
  { id: "discovery", title: "Discovery" },
  { id: "limits", title: "Limits" },
] as const;

export const instant = false;

export default function DocumentationPage() {
  return (
    <Suspense fallback={<PublicFrameFallback />}>
      <DocumentationScreen />
    </Suspense>
  );
}

async function DocumentationScreen() {
  const session = await readPublicSession();
  const content = <DocumentationContent />;
  if (session) {
    return (
      <AppShell>
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-10">{content}</div>
      </AppShell>
    );
  }
  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-12 md:px-6 md:py-16">
        {content}
      </main>
      <PublicFooter />
    </>
  );
}

function DocumentationContent() {
  return (
    <>
        <header className="flex max-w-2xl flex-col gap-4">
          <p className="text-sm font-medium text-muted-foreground">Documentation</p>
          <h1 className="text-4xl font-semibold tracking-tight text-balance">Use Modernize Utah sign-in</h1>
          <p className="text-base leading-7 text-muted-foreground">
            A person has one identity at this portal. Each application is an account with its own client, approved
            callbacks, and sessions. Applications sign people in with the OAuth 2.1 authorization-code flow and PKCE
            S256. A full-page redirect and an iframe use the same endpoints.
          </p>
        </header>
        <div className="grid items-start gap-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
          <nav aria-label="On this page" className="lg:sticky lg:top-6">
            <p className="mb-3 text-sm font-medium">On this page</p>
            <ol className="flex flex-col gap-2 text-sm">
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="flex min-w-0 flex-col gap-12">
            <Section id="sign-in" title="Sign in">
              <p>
                Create an identity at <Link href="/sign-up">sign-up</Link>, then return through{" "}
                <Link href="/sign-in">sign-in</Link>. The first sign-up also creates a personal account.
              </p>
              <p>A person turns these methods on from their profile. Any method that is on can sign them in by itself:</p>
              <ul>
                <li>Email and password. A password is 12 to 128 characters.</li>
                <li>Email code</li>
                <li>Passkey on this device, or a security key</li>
                <li>Email and a code from an authenticator app</li>
                <li>Google, Facebook, Instagram, X, Apple, LinkedIn, GitHub, and Prisma</li>
              </ul>
              <p>
                They can also require a second step after the password. That step is an authenticator code, an email
                code, or a passkey. The other methods still sign them in on their own.
              </p>
              <p>A social button appears when this portal has credentials for that provider.</p>
              <p>
                When an application sends you here, confirm <strong>Continue</strong>. That confirmation applies to
                that application only. Signing in to a second application leaves the first session in place. From the
                signed-in portal you can open Accounts, Directory, Sessions, and Profile, and you can end a session
                from Sessions.
              </p>
            </Section>

            <Section id="register" title="Register an application">
              <ol>
                <li>Sign in and open Accounts.</li>
                <li>Create an account with an app title, a slug, and an optional description and image.</li>
                <li>Copy the client id and client secret from the dialog. Download the JSON file if you want the same values plus the authorize and token URLs.</li>
                <li>Save the approved domains, callback URLs, and email allowlist.</li>
              </ol>
              <p>
                The slug uses lowercase letters, numbers, and hyphens, starts and ends with a letter or number, and is
                at most 63 characters. The title is required and at most 80 characters. The description is at most 280
                characters. An image is an https URL, or a PNG, JPEG, WebP, or GIF upload under 2 MB. People see the
                title, description, and image on the confirmation screen.
              </p>
              <p>
                Creating the account issues a client id that starts with <code>muc_</code> and a client secret that
                starts with <code>mus_</code>. The secret is shown once. Closing the dialog leaves only a hash on the
                server. An owner or admin can issue a new secret later, and the previous secret stops working.
              </p>
              <p>
                An application with no client secret is a public client and proves itself with PKCE. After a secret is
                issued, token and revocation requests include that secret.
              </p>
              <h3>Callbacks and who can sign in</h3>
              <p>
                An approved domain is a hostname such as <code>example.org</code> or <code>localhost</code>. The portal
                ignores a scheme, path, and port on that field. A callback URL must match a saved callback exactly,
                including path, query, and trailing slash, and its host must be an approved domain or a subdomain of
                one.
              </p>
              <p>
                Callbacks use https. <code>localhost</code> and <code>127.0.0.1</code> may use http. A callback cannot
                include a username, password, or fragment.
              </p>
              <p>
                Leave the email allowlist empty to admit every address. Add addresses to admit only those people. The
                comparison is case-insensitive. A successful sign-in creates a session for that application and does
                not give the person the application account. An owner or admin can change this configuration.
              </p>
            </Section>

            <Section id="authorize" title="Send someone to sign in">
              <p>
                Send the browser to <code>GET /oauth/authorize</code>. Keep the <code>state</code> and the PKCE
                verifier in that person&apos;s server-side session before the redirect, then compare <code>state</code>{" "}
                when the browser returns.
              </p>
              <CodeBlock label="Create a PKCE challenge and authorization URL">{`const bytes = crypto.getRandomValues(new Uint8Array(32));
const verifier = base64url(bytes);
const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
const challenge = base64url(new Uint8Array(digest));

const url = new URL("/oauth/authorize", issuer);
url.searchParams.set("response_type", "code");
url.searchParams.set("client_id", clientId);
url.searchParams.set("redirect_uri", "https://app.example.org/callback");
url.searchParams.set("code_challenge", challenge);
url.searchParams.set("code_challenge_method", "S256");
url.searchParams.set("state", state);
url.searchParams.set("scope", "openid profile email");
window.location.assign(url);`}</CodeBlock>
              <p>
                <code>base64url</code> is standard base64 with <code>+</code> replaced by <code>-</code>, <code>/</code>{" "}
                replaced by <code>_</code>, and padding removed. A 32-byte verifier meets the 43-character minimum.
              </p>
              <div className="overflow-x-auto" tabIndex={0} aria-label="Authorization request parameters">
                <table aria-labelledby="authorize-parameters">
                  <caption id="authorize-parameters" className="sr-only">
                    Authorization request parameters
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Parameter</th>
                      <th scope="col">Required</th>
                      <th scope="col">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">response_type</th>
                      <td>Yes</td>
                      <td>
                        <code>code</code>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">client_id</th>
                      <td>Yes</td>
                      <td>The application client id</td>
                    </tr>
                    <tr>
                      <th scope="row">redirect_uri</th>
                      <td>Yes</td>
                      <td>A saved callback URL</td>
                    </tr>
                    <tr>
                      <th scope="row">code_challenge</th>
                      <td>Yes</td>
                      <td>Base64url SHA-256 of the verifier, 43 to 128 characters from <code>A-Z</code>, <code>a-z</code>, <code>0-9</code>, <code>-</code>, and <code>_</code></td>
                    </tr>
                    <tr>
                      <th scope="row">code_challenge_method</th>
                      <td>Yes</td>
                      <td>
                        <code>S256</code>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">state</th>
                      <td>Yes</td>
                      <td>An unguessable value, at most 512 characters</td>
                    </tr>
                    <tr>
                      <th scope="row">scope</th>
                      <td>No</td>
                      <td>
                        A space-separated list of <code>openid</code>, <code>profile</code>, and <code>email</code>.
                        Omitted requests receive all three.
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">nonce</th>
                      <td>No</td>
                      <td>An optional value, at most 512 characters, returned inside the issued tokens</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                A person who still needs to sign in is taken to the sign-in page and brought back to this request. After
                they choose <strong>Continue</strong>, the browser returns to the callback with <code>code</code> and{" "}
                <code>state</code>. The code starts with <code>mucode_</code>, works once, and expires 60 seconds after
                it is issued.
              </p>
              <p>
                If the application refuses that email, the callback receives{" "}
                <code>error=access_denied</code>, <code>error_description</code>, and the original <code>state</code>.
                An unknown client or a callback that is not registered stays on the portal, so the application can trust
                a redirect only when <code>redirect_uri</code> was saved in advance.
              </p>
            </Section>

            <Section id="embed" title="Embed sign-in">
              <p>
                An application can show this portal inside an iframe. Register a callback on the same origin as the
                page that contains the iframe, and approve that host. The iframe loads <code>GET /oauth/authorize</code>{" "}
                with the same parameters as a full-page sign-in. <code>base64url</code> is the encoding described above.
              </p>
              <p>
                After the person chooses <strong>Continue</strong>, the portal redirects the iframe to that callback.
                A granted sign-in arrives as <code>code</code> and <code>state</code>. A refused email arrives as{" "}
                <code>error</code>, <code>error_description</code>, and <code>state</code>. The callback page posts
                that result to the parent window. The target origin is the parent page&apos;s origin.
              </p>
              <CodeBlock label="Page that embeds the portal">{`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Sign in</title>
  </head>
  <body>
    <iframe title="Sign in with Modernize Utah" style="width: 100%; height: 640px; border: 0"></iframe>
    <script type="module">
      const issuer = "https://mu-auth.org";
      const clientId = "muc_client";
      const redirectUri = location.origin + "/callback";
      const frame = document.querySelector("iframe");

      function base64url(bytes) {
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
      }

      const verifierBytes = crypto.getRandomValues(new Uint8Array(32));
      const verifier = base64url(verifierBytes);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      const challenge = base64url(new Uint8Array(digest));
      const state = base64url(crypto.getRandomValues(new Uint8Array(32)));

      const authorize = new URL("/oauth/authorize", issuer);
      authorize.searchParams.set("response_type", "code");
      authorize.searchParams.set("client_id", clientId);
      authorize.searchParams.set("redirect_uri", redirectUri);
      authorize.searchParams.set("code_challenge", challenge);
      authorize.searchParams.set("code_challenge_method", "S256");
      authorize.searchParams.set("state", state);
      authorize.searchParams.set("scope", "openid profile email");
      frame.src = authorize;

      window.addEventListener("message", (event) => {
        if (event.origin !== location.origin || event.source !== frame.contentWindow) {
          return;
        }
        const message = event.data;
        if (!message || message.type !== "authorization_response" || message.state !== state) {
          return;
        }
        if (message.error) {
          frame.replaceWith(message.error_description || message.error);
          return;
        }
        fetch("/api/oauth/finish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: message.code, verifier }),
        });
      });
    </script>
  </body>
</html>`}</CodeBlock>
              <p>
                The parent keeps the verifier and <code>state</code>. It accepts a message only when the origin is its
                own, the source is that iframe, the type is <code>authorization_response</code>, and{" "}
                <code>state</code> matches. It then sends the code and verifier to its own server.
              </p>
              <CodeBlock label="Callback page inside the iframe">{`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Signing in</title>
  </head>
  <body>
    <p>Signing in.</p>
    <script>
      const params = new URLSearchParams(location.search);
      const message = {
        type: "authorization_response",
        state: params.get("state"),
      };
      const error = params.get("error");
      if (error) {
        message.error = error;
        message.error_description = params.get("error_description");
      } else {
        message.code = params.get("code");
      }
      window.parent.postMessage(message, location.origin);
    </script>
  </body>
</html>`}</CodeBlock>
              <p>
                The application server exchanges the code within 60 seconds and reads the profile. A confidential
                client adds <code>client_secret</code> on the server. A public client omits it. Return the access token
                and ID token to the parent page. Keep the refresh token on the server and refresh it before{" "}
                <code>expires_in</code> elapses.
              </p>
              <CodeBlock label="Exchange the code and return the JWTs">{`const tokenResponse = await fetch(new URL("/oauth/token", issuer), {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: verifier,
  }),
});
const tokens = await tokenResponse.json();

const profileResponse = await fetch(new URL("/oauth/userinfo", issuer), {
  headers: { Authorization: "Bearer " + tokens.access_token },
});
const profile = await profileResponse.json();

return Response.json({
  access_token: tokens.access_token,
  id_token: tokens.id_token,
  expires_in: tokens.expires_in,
  token_type: tokens.token_type,
  profile,
});`}</CodeBlock>
              <p>
                The access token and ID token are the JWTs from the token response. This portal signs them with a
                shared secret. The parent page calls userinfo with the access token to read the person.
              </p>
              <p>
                The person signs in inside the iframe. A browser can withhold this portal&apos;s cookie from a
                cross-site frame, so a later visit can show the sign-in form again. Give the iframe a title and enough
                height for that form.
              </p>
            </Section>

            <Section id="exchange" title="Exchange the code">
              <p>
                From the application server, <code>POST /oauth/token</code> with{" "}
                <code>application/x-www-form-urlencoded</code>. A JSON object whose values are strings is also accepted.
                A confidential client can send the client id and secret in that body, or as HTTP Basic authentication.
              </p>
              <CodeBlock label="Exchange an authorization code">{`curl -s -X POST "$ISSUER/oauth/token" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -d "grant_type=authorization_code" \\
  -d "code=CODE" \\
  -d "redirect_uri=https://app.example.org/callback" \\
  -d "client_id=CLIENT_ID" \\
  -d "client_secret=CLIENT_SECRET" \\
  -d "code_verifier=VERIFIER"`}</CodeBlock>
              <p>
                <code>redirect_uri</code> matches the authorization request, and <code>code_verifier</code> is the
                original verifier. A public client omits <code>client_secret</code>.
              </p>
              <CodeBlock label="Token response">{`{
  "access_token": "<jwt>",
  "token_type": "Bearer",
  "expires_in": 900,
  "refresh_token": "mur_…",
  "id_token": "<jwt>",
  "scope": "openid profile email"
}`}</CodeBlock>
              <p>
                The access token and ID token are HS256 JWTs that expire after 15 minutes. This portal does not publish
                a public signing key. Read the person from the userinfo endpoint with the access token.
              </p>
            </Section>

            <Section id="profile" title="Read the profile">
              <p>
                <code>GET /oauth/userinfo</code> with <code>Authorization: Bearer ACCESS_TOKEN</code>.
              </p>
              <CodeBlock label="Read the profile">{`curl -s "$ISSUER/oauth/userinfo" \\
  -H "Authorization: Bearer ACCESS_TOKEN"`}</CodeBlock>
              <CodeBlock label="Profile response">{`{
  "sub": "user id",
  "email": "person@example.org",
  "name": "Person Name",
  "account_id": "application id",
  "authenticator": "email-password"
}`}</CodeBlock>
              <p>
                <code>authenticator</code> is the method used for that application session, such as{" "}
                <code>email-password</code>, <code>otp</code>, <code>passkey</code>, <code>email-authenticator</code>,{" "}
                <code>google</code>, <code>github</code>, or <code>prisma</code>. A revoked or expired session returns{" "}
                <code>invalid_token</code>.
              </p>
            </Section>

            <Section id="refresh" title="Refresh and revoke">
              <p>
                Exchange a refresh token before the access token expires. Each successful refresh returns a new access
                token, ID token, and refresh token. The presented refresh token cannot be used again. Presenting a
                refresh token that was already rotated revokes that application session, and the person signs in again.
              </p>
              <CodeBlock label="Refresh an access token">{`curl -s -X POST "$ISSUER/oauth/token" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -d "grant_type=refresh_token" \\
  -d "refresh_token=REFRESH_TOKEN" \\
  -d "client_id=CLIENT_ID" \\
  -d "client_secret=CLIENT_SECRET"`}</CodeBlock>
              <p>
                Revoke a refresh token or an access token with <code>POST /oauth/revoke</code>. This endpoint reads a
                form body. Revoking a refresh token ends that token family and the application session. Revoking an
                access token ends the application session. A successful call returns an empty 200 response, including
                when the token is already unknown.
              </p>
              <CodeBlock label="Revoke a token">{`curl -s -X POST "$ISSUER/oauth/revoke" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -d "token=TOKEN" \\
  -d "client_id=CLIENT_ID" \\
  -d "client_secret=CLIENT_SECRET"`}</CodeBlock>
            </Section>

            <Section id="discovery" title="Discovery">
              <p>
                <code>GET /.well-known/openid-configuration</code> and{" "}
                <code>GET /.well-known/oauth-authorization-server</code> publish the same metadata: the issuer, the
                authorize, token, userinfo, and revocation endpoints, and the supported response type, grants, PKCE
                method, scopes, and client authentication methods. The response may be cached for five minutes.
              </p>
              <p>
                Supported client authentication is <code>none</code> for a public client, <code>client_secret_post</code>,
                and <code>client_secret_basic</code> on the token endpoint.
              </p>
            </Section>

            <Section id="limits" title="Limits">
              <div className="overflow-x-auto" tabIndex={0} aria-label="Token and session lifetimes">
                <table aria-labelledby="lifetime-limits">
                  <caption id="lifetime-limits" className="sr-only">
                    Token and session lifetimes
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Item</th>
                      <th scope="col">Lifetime</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Authorization code</th>
                      <td>60 seconds, one use</td>
                    </tr>
                    <tr>
                      <th scope="row">Access token and ID token</th>
                      <td>15 minutes</td>
                    </tr>
                    <tr>
                      <th scope="row">Refresh token</th>
                      <td>30 days, rotated on use</td>
                    </tr>
                    <tr>
                      <th scope="row">Application session</th>
                      <td>30 days, separate for each application</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                Token errors use <code>error</code> and <code>error_description</code>. <code>invalid_client</code> and{" "}
                <code>invalid_token</code> return 401. Other rejected token requests return 400. The portal answers 503
                when sign-in is not configured.
              </p>
            </Section>
          </div>
        </div>
    </>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section
      id={id}
      className="flex scroll-mt-8 flex-col gap-4 text-sm leading-6 [&_a]:underline [&_a]:underline-offset-4 [&_h3]:text-base [&_h3]:font-semibold [&_li_code]:rounded [&_li_code]:bg-muted [&_li_code]:px-1 [&_li_code]:py-0.5 [&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-2 [&_ol]:pl-5 [&_p_code]:rounded [&_p_code]:bg-muted [&_p_code]:px-1 [&_p_code]:py-0.5 [&_table]:w-full [&_td]:border-b [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_td_code]:rounded [&_td_code]:bg-muted [&_td_code]:px-1 [&_td_code]:py-0.5 [&_th]:border-b [&_th]:border-border [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:align-top [&_th]:font-medium [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5 [&_code]:font-mono"
    >
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function CodeBlock({ label, children }: { label: string; children: string }) {
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      className="overflow-x-auto rounded-md border border-border bg-muted p-4 text-xs leading-5"
    >
      <code>{children}</code>
    </pre>
  );
}
