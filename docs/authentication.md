# Authentication

This service is the Modernize Utah sign-in portal. A person has one identity. An account is an application. Membership joins people and accounts. A sign-in to one account does not replace the session for another account.

Public instructions for people and applications are at `/documentation`.

Better Auth stores the identity: users, passwords, and provider connections. The portal stores the application session separately, with the user, the authenticator, and the account.

## Sign-in

`/sign-in` and `/sign-up` are the portal forms. A child account that cannot use OAuth signs in at `/sign-in/child`. If that child has a real email address, **Email me a code** on `/sign-in` still works.

- Email and password. Passwords must be 12 to 128 characters.
- Email code
- Passkey on this device, or a security key
- Authenticator app, checked after email and password when the person has enrolled one
- Google, Facebook, Instagram, X, Apple, LinkedIn, and GitHub, when that provider's client id and secret are set

Social buttons appear only for providers that have credentials. The first sign-up creates the person and a personal account.

A signed-in parent can create a child account with `POST /api/auth/create-child`. `GET` on that route returns the JSON contract. An application can call the same route with the parent's OAuth access token. That token stays valid while the application session is active, so the application does not need the parent to sign in again after 15 minutes. The body takes `username`, `password`, `parentAccountEmail`, `firstName`, and `lastName`. `allowOauth` is optional. `childAccountEmail` is required when `allowOauth` is true. When OAuth is allowed, the child can use the normal sign-in page. When it is not, the child uses `/sign-in/child` with the parent email, child username, and child password. A child with a real email can still request an email code on `/sign-in`. A successful child sign-in emails the parent.

A signed-in person can confirm the current password with `POST /api/auth/check-password`. `GET` on that route returns the JSON contract. The same session cookie or OAuth access token used for create-child is accepted. The body takes `password`, and optional `userId` or `username`. Omit those identifiers to use the signed-in person. A parent may name one of their child accounts. A match returns `{ "status": true }`.

A signed-in person can change a password with `POST /api/auth/change-password`. `GET` on that route returns the JSON contract. The body takes `currentPassword`, `newPassword`, and optional `userId` or `username`. A person may change their own password, and a parent may change a child account password. A successful change returns `{ "status": true, "userId": "..." }`.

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
| `GET /.well-known/openid-configuration` | Publish the server metadata |

Rules:

- `response_type=code` only. Implicit grants and the `plain` PKCE method are rejected.
- `state` is required.
- The code is single-use and lasts about 60 seconds.
- Access tokens and ID tokens are HS256 JWTs signed with `BETTER_AUTH_SECRET`. An access token stays valid while its application session is active. An ID token lasts 15 minutes. There is no public JWKS. Applications that cannot hold the signing secret should call userinfo.
- Refresh tokens are opaque and hashed. Rotation issues a new token. Reuse revokes that token family and the portal session.
- A public client omits the client secret and relies on PKCE. A confidential client must present the secret.
- Scopes are `openid`, `profile`, and `email`.

An application can load the authorize URL in an iframe. The registered callback, on the same origin as the embedding page, posts the code and state to the parent. The application server exchanges that code for the JWTs. Steps and samples are in the Embed sign-in section of `/documentation`.

## Sessions

The browser cookie is the portal login. `PortalSession` is the application session. It records the user, the authenticator, and the account. Signing in to a second account creates another portal session and leaves the first one in place.

## Email

Email codes call `sendAuthEmail` in `src/server/auth/mailer.ts`.

`AUTH_EMAIL_MODE=log` prints the message in the server console and is refused when `NODE_ENV` is production. Production sends through Resend when `RESEND_API_KEY` and `EMAIL_FROM` are set. `RESEND_API_URL` overrides the default Resend endpoint.

## Credentials for machines

The template API key and Better Auth JWT routes remain for the existing service layer. Portal applications should use the OAuth endpoints above. `/api/bff` accepts the portal session cookie only.
