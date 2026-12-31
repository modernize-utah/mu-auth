# Authentication

This service is the Modernize Utah sign-in portal. A person has one identity. An account is an application. Membership joins people and accounts. A sign-in to one account does not replace the session for another account.

Public instructions for people and applications are at `/documentation`.

Better Auth stores the identity: users, passwords, and provider connections. The portal stores the application session separately, with the user, the authenticator, and the account.

## Sign-in

`/sign-in` and `/sign-up` are the portal forms. A child account that cannot use OAuth signs in at `/sign-in/child`. If that child has a real email address, **Email me a code** on `/sign-in` still works.

- Passkey on this device, or a security key. Passkeys are discoverable and support autofill.
- Email and password. Passwords must be 12 to 128 characters.
- Email code or link
- Authenticator app, checked after email and password when the person has enrolled one
- Google, Facebook, Instagram, X, Apple, LinkedIn, and GitHub, when that provider's client id and secret are set

Social buttons appear only for providers that have credentials. The first sign-up creates the person and a personal account.

### Email ownership and linking

Email challenges live in `src/server/auth/email-challenge.ts` and are exposed under `/api/auth/email-challenge/`. A challenge is bound to the browser that started it by a signed cookie, lasts 10 minutes, and allows five guesses. Each address can receive one code per purpose every 30 seconds and eight per hour.

- Password and passkey sign-up require a verified code first.
- The sign-in email also has a link to `/auth/approve-email`. The person picks the number shown on the waiting screen, and only the waiting browser is signed in.
- A provider is linked automatically only when both the provider and this portal verified the email. Otherwise the person connects it from the profile. Only Apple may be connected with a different email.
- Accounts created before verification was required are asked to verify after sign-in. If such an account signs in by email, its old credentials are kept only after the person proves the password or authenticator. Otherwise they are discarded. A child must give the parent-set password once.
- A password reset keeps the second step, ends every session, and sends a notice. Restricted child accounts go through their parent.
- Adding a passkey or password, connecting a provider, and deleting an account require a sign-in from the last 10 minutes.
- `check-password` and standalone authenticator sign-in lock for 15 minutes after five failures.

### Credential APIs


A signed-in parent can create a child account with `POST /api/auth/create-child`. `GET` on that route returns the JSON contract. An application can call the same route with the parent's OAuth access token. That token stays valid while the application session is active, so the application does not need the parent to sign in again after 15 minutes. The body takes `username`, `password`, `parentAccountEmail`, `firstName`, and `lastName`. `allowOauth` is optional. `childAccountEmail` is required when `allowOauth` is true. When OAuth is allowed, the child can use the normal sign-in page. When it is not, the child uses `/sign-in/child` with the parent email, child username, and child password. A child with a real email can still request an email code on `/sign-in`. A successful child sign-in emails the parent.

A signed-in person can confirm the current password with `POST /api/auth/check-password`. `GET` on that route returns the JSON contract. The same session cookie or OAuth access token used for create-child is accepted. The body takes `password`, and optional `userId` or `username`. Omit those identifiers to use the signed-in person. A parent may name one of their child accounts. A match returns `{ "status": true }`.

A signed-in person can change a password with `POST /api/auth/change-password`. `GET` on that route returns the JSON contract. The body takes `currentPassword`, `newPassword`, and optional `userId` or `username`. A person may change their own password, including a child account changing its own password, and a parent may change a child account password. A successful change returns `{ "status": true, "userId": "..." }`.

A signed-in person can change their own username with `POST /api/auth/update-username`. `GET` on that route returns the JSON contract. The same session cookie or OAuth access token is accepted. The body takes `username`. A child account may change its own username. The username must be 3 to 30 letters, numbers, dots, or underscores, and it must be unused. A child account with a synthetic email also gets a matching synthetic email. A successful change returns `{ "status": true, "userId": "...", "username": "...", "email": "..." }`.

A signed-in parent can set a child account password with `POST /api/auth/set-password`. `GET` on that route returns the JSON contract. The same session cookie or OAuth access token is accepted. The body takes `password` and `userId` or `username` for that child. The current password is not required. A successful set returns `{ "status": true, "userId": "..." }`.

A signed-in person can create a six-digit pincode with `POST /api/auth/create-pincode` and confirm it with `POST /api/auth/authenticate-pincode`. `GET` on each route returns the JSON contract. The same session cookie or OAuth access token is accepted. The body takes `pincode`, and optional `userId` or `username`. Omit those identifiers to use the signed-in person. A parent may name one of their child accounts. Any other account is rejected. The pincode is stored as a hash. A match returns `{ "status": true }`. Five failed attempts lock that pincode for 15 minutes.

A signed-in person can replace an existing pincode with `PATCH /api/auth/update-pincode`. `GET` on that route returns the JSON contract. The body matches create. A person may update their own pincode, and a parent may update a child account. The account must already have a pincode. A successful update clears a lock and returns `{ "status": true, "userId": "..." }`.

A signed-in person can read whether a pincode is set with `GET` or `POST /api/auth/pincode-status`. Optional `userId` or `username` may name the signed-in person or a child account. The response is `{ "hasPincode": true, "userId": "..." }`.

`src/proxy.ts` checks that a session cookie exists on `/app`. The app layout and each backend-for-frontend handler check the session again. Without `DATABASE_URL` and `BETTER_AUTH_SECRET`, auth routes return 503 and the sign-in page explains what to set.

## Accounts

An owner or admin can set the title, description, image, approved domains, callback URLs, and an optional email allowlist. Creating an account issues a client id. The client secret is shown once. An empty allowlist admits any email. A non-empty allowlist admits only those addresses. The accounts list shows applications this person owns or administers. Signing in through an application does not add that application to the person's accounts.

A callback URL must match exactly, and its host must be an approved domain or a subdomain of one. Localhost may use http. Every other callback uses https.

## OAuth 2.1

Applications use the authorization-code flow.

| Endpoint | Purpose |
| --- | --- |
| `GET /oauth/authorize` | Start sign-in for a client. A signed-in person can continue, sign out, or switch accounts. |
| `POST /oauth/approve` | Issue a one-time code after the person confirms |
| `POST /oauth/token` | Exchange a code or rotate a refresh token |
| `GET /oauth/userinfo` | Read the person represented by an access token |
| `POST /oauth/revoke` | Revoke a refresh token or access token |
| `GET /oauth/logout` | Confirm sign-out and return to `post_logout_redirect_uri` |
| `GET /.well-known/jwks.json` | Publish the RS256 key for mobile ID tokens |
| `GET /.well-known/openid-configuration` | Publish the server metadata |

Rules:

- `response_type=code` only. Implicit grants and the `plain` PKCE method are rejected.
- `state` is required.
- The code is single-use and lasts about 60 seconds.
- Access tokens and web ID tokens are HS256 JWTs signed with `BETTER_AUTH_SECRET`. A web access token stays valid while its application session is active. An ID token lasts 15 minutes. Applications that cannot hold the signing secret should call userinfo.
- Redirects include `iss`. Optional parameters are `prompt` (`login`, `create`), `max_age`, `login_hint`, `acr_values` (`urn:mu-auth:acr:mfa`), and `platform=ios`.
- Tokens carry `amr`, `acr`, `auth_time`, `email_verified`, and `child_account`. The server records the method when the browser session is created.
- Refresh tokens are opaque and hashed. Rotation issues a new token. Reuse revokes that token family and the portal session.
- A public client omits the client secret and relies on PKCE. A confidential client must present the secret.
- Scopes are `openid`, `profile`, and `email`, plus `account` for mobile clients whose owner enabled it.

An application can load the authorize URL in an iframe. The registered callback, on the same origin as the embedding page, posts the code and state to the parent. The application server exchanges that code for the JWTs. Steps and samples are in the Embed sign-in section of `/documentation`.

## Mobile clients

An account can have one public mobile client (`muc_m_…`), configured in its Mobile section. Integration samples are at `/documentation/mobile`.

- Callbacks are https on an approved domain or a reverse-domain private scheme.
- Codes, refresh tokens, and sessions record the issuing client.
- ID tokens use RS256. The key is generated on first use and stored encrypted in `oauth_signing_keys`.
- Claims are limited to the granted scopes. Credential APIs reject mobile tokens without the `account` scope.
- Access tokens last 15 minutes. Refresh rotation is atomic, allows a 30-second retry, and extends the session up to 90 days.

## Sign in with Apple

Create an App ID with Sign in with Apple, a Services ID with the return URL `https://mu-auth.org/api/auth/callback/apple`, and a Sign in with Apple key. Set `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY`. The ES256 client secret is generated for 24 hours and renewed automatically. Register the Resend sending domain with Apple's private email relay.

Mobile clients always use iOS mode. Other clients use it per account or with `platform=ios`. In that mode Apple is first and other providers are hidden when Apple is not configured. Owners can also hide all social login.

Provider tokens are not stored, except an encrypted Apple refresh token used for revocation. Set the notification endpoint to `https://mu-auth.org/api/apple/notifications`. `consent-revoked` and `account-deleted` end sessions started with Apple, and `account-deleted` also removes the connection.

## Account management and deletion

`/account`, `/account/security`, `/account/providers`, and `/account/delete` are hosted pages. With `client_id`, a registered `redirect_uri`, and `state`, they return to the app. They use `/api/bff/account`.

`account_grants` records which applications a person has used. Deletion removes sessions in every application, child accounts, verification records, and stored images of removed applications. Apple revocations and signed webhooks are queued in `privacy_tasks` and retried up to 12 times. Retries run after requests to `/oauth/token`, so they wait for that traffic.

## Sessions

The browser cookie is the portal login. `PortalSession` is the application session. It records the user, the authenticator, and the account. Signing in to a second account creates another portal session and leaves the first one in place.

## Email

Email codes call `sendAuthEmail` in `src/server/auth/mailer.ts`.

`AUTH_EMAIL_MODE=log` prints the message in the server console and is refused when `NODE_ENV` is production. Production sends through Resend when `RESEND_API_KEY` and `EMAIL_FROM` are set. `RESEND_API_URL` overrides the default Resend endpoint.

## End-to-end tests

Signed-in Playwright specs that create people need to read email codes. Use a throwaway database, run `node e2e/mailbox.mjs`, start the app with `AUTH_EMAIL_MODE=send RESEND_API_KEY=e2e EMAIL_FROM=e2e@example.org RESEND_API_URL=http://127.0.0.1:4011/emails`, and run `E2E_SIGN_UP=1 npm run test:e2e`. The `iphone` project needs `npx playwright install webkit`.

Before release, test each method on a real iPhone inside `ASWebAuthenticationSession`, including Hide My Email and deletion.

## Credentials for machines

The template API key and Better Auth JWT routes remain for the existing service layer. Portal applications should use the OAuth endpoints above. `/api/bff` accepts the portal session cookie only.
