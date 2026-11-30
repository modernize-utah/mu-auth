# Authentication

People sign in with an account stored in this app's Postgres database. Machines call the API or MCP with an API key or a short-lived JWT.

Better Auth runs inside the app. It keeps users, sessions, passwords, OAuth accounts, magic links, email codes, and passkeys in the tables from `prisma/migrations/20261125190000_identity`. There is no hosted user directory.

## People

`/sign-in` and `/sign-up` are this app's forms.

- Email and password. Passwords must be 12 to 128 characters. The hash stays in the `account` table.
- Email magic link. The link expires in 5 minutes and is stored hashed.
- Email code. A 6-digit one-time password, also stored hashed.
- Google, when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. The redirect URI is `<BETTER_AUTH_URL>/api/auth/callback/google`.
- Passkeys. After sign-in, Branding has "Register this device". The next sign-in can use the platform biometric prompt or device PIN. The private key never leaves the device.

The first successful sign-up creates a user and a private workspace. The workspace slug is derived from the user id. Membership role is `owner`. Later sessions reuse that membership.

`src/proxy.ts` only checks that a session cookie exists on `/app`. It does not query the database. The app layout calls `getSession()` and redirects to `/sign-in` when the session is missing. Each backend-for-frontend handler calls `getSession()` again and checks that the session's tenant still has a membership. Without `DATABASE_URL` and `BETTER_AUTH_SECRET`, auth routes return 503 and the sign-in page explains what to set.

## Email delivery

Magic links and email codes call `sendAuthEmail` in `src/server/auth/mailer.ts`.

`AUTH_EMAIL_MODE=log` prints the message in the server console. That mode throws in production. For a deployed app, replace the body of `sendAuthEmail` with your mail provider. Until you do, password, Google, and passkeys still work, and email link and email code do not.

## API key

Send either header:

```text
X-Api-Key: wak_...
Authorization: Bearer wak_...
```

`readCredential` accepts only tokens that start with `wak_`. The hash is looked up under the `api-key` scope. The actor has a tenant id and a null user id.

## JWT

A signed-in browser can ask Better Auth for a 15-minute JWT:

```text
GET /api/auth/token
```

The cookie session authorizes that call. Send the returned token to the API or MCP:

```text
Authorization: Bearer <jwt>
```

A token with three segments and no `wak_` prefix is treated as a JWT. Verification uses the public keys in the `jwks` table. The payload must include `sub` (the user id) and `tenantId`. The membership is checked again, so removing a member rejects the token even before it expires. A token without `tenantId` is rejected.

The private signing key is encrypted in `jwks`. Do not copy it into the client.

## What the backend-for-frontend accepts

`/api/bff` uses the session cookie only. Sending an API key there does not authenticate the request.
