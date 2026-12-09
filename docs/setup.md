# Setup

Node.js 24 or newer is required. The template uses npm.

```bash
npm install
cp .env.example .env.local
npm test
npm run dev
```

`npm install` generates the Prisma client. The dev server opens at `http://localhost:3000`. Leave the placeholder values in `.env.local` until you provision the services below. Do not commit `.env.local`.

## Choose a Vercel team

The Vercel CLI will not pick a team for you. From `vercel teams ls`, choose the team that should own the app, then link this directory:

```bash
vercel link --scope <team-slug> --yes
```

## Postgres

Neon is the database. From the linked project:

```bash
vercel integration add neon --yes --no-claim
vercel env pull .env.local --yes
```

That writes `DATABASE_URL` (pooled, used by the app) and usually `DATABASE_URL_UNPOOLED` (used by Prisma migrations). Apply the checked-in migration and seed the demo tenant:

```bash
npm run db:migrate
npm run db:seed
```

The demo tenant slug is `demo`. It has no user until someone signs up. A new account creates its own workspace.

## Authentication

Users live in this database. Generate a secret and set the local origin:

```bash
openssl rand -base64 32
```

Put the result in `BETTER_AUTH_SECRET`. Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to `http://localhost:3000`. Set `AUTH_EMAIL_MODE=log` so email codes print in the server console. That mode is refused in production. Replace `sendAuthEmail` before you rely on email sign-in in a deployed app.

Password sign-in works without email delivery. Google needs a Google OAuth client whose redirect URI is `http://localhost:3000/api/auth/callback/google`, with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local`. Prisma needs `PRISMA_CLIENT_ID` and `PRISMA_CLIENT_SECRET`. Its redirect URI is `${BETTER_AUTH_URL}/api/auth/callbacks/prisma`, which is `https://mu-auth.org/api/auth/callbacks/prisma` in production. Passkeys are created during sign-up or from Profile. The browser asks for a biometric check, a device PIN, or a security key. A passkey created on localhost does not work on `mu-auth.org`. An authenticator app can be enrolled during sign-up or from Profile, and then email-and-password sign-in asks for its code.

The first sign-up creates the user, a tenant, and an owner membership. No webhook is required.

## Blob

Create a public Blob store and connect it to the project. Account images are stored with public access so the browser can load the Blob URL directly. Production reads `BLOB_STORE_ID` through Vercel OIDC. Local uploads also need `BLOB_READ_WRITE_TOKEN` in `.env.local`.

Files are stored under `tenants/<tenantId>/`. The browser uploads through `POST /api/bff/files` as `multipart/form-data` with a `file` field.

## Tenant subdomains

`NEXT_PUBLIC_ROOT_DOMAIN` is the site apex, such as `example.com`. A host of `acme.example.com` loads that tenant's public brand on the server. `localhost` without a subdomain does not select a tenant.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm test` | Jest |
| `npm run test:e2e` | Playwright. Installs a browser on first run via `npx playwright install chromium` |
| `npm run db:migrate` | Apply SQL migrations |
| `npm run db:migrate:dev` | Create a new migration after a schema change |
| `npm run db:seed` | Insert the demo tenant when `DATABASE_URL` is set |
| `npx tsx scripts/create-api-key.ts <tenantId> [name]` | Print a new API key once |

The key script prints the raw token in your terminal. Only the hash is stored.
