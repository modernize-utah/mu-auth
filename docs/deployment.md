# Deployment

The project is a Next.js app on Vercel. `vercel.ts` sets the framework and the build command. The build generates the Prisma client and then runs `next build`.

## Project

From the team you chose in [setup.md](setup.md):

```bash
vercel link --scope <team-slug> --yes
vercel integration add neon --yes --no-claim
```

Create a private Blob store in the project and connect it. Pull the variables locally with `vercel env pull .env.local --yes`. Production already receives them when the integrations are connected.

Set these yourself:

- `BETTER_AUTH_SECRET` from `openssl rand -base64 32`
- `BETTER_AUTH_URL` = the production origin
- `NEXT_PUBLIC_APP_URL` = the production origin
- `NEXT_PUBLIC_ROOT_DOMAIN` = the apex domain, without a tenant label
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` if Google sign-in should be on
- Replace `sendAuthEmail` and do not set `AUTH_EMAIL_MODE=log`

Leave `BETTER_AUTH_URL` unset on Preview so each preview origin is inferred from the request. Add the preview origin to the Google OAuth client when that deployment should use Google.

## Database

Apply migrations as part of release, against the unpooled URL:

```bash
npm run db:migrate
```

Do this before traffic uses a new required column. `npm run db:seed` is for a fresh environment that should contain the demo tenant. It is not part of every production deploy.

## Domains

Attach the apex and a wildcard `*.example.com` if each tenant has a subdomain. Point `NEXT_PUBLIC_ROOT_DOMAIN` at `example.com`. The home page then loads `acme.example.com` as the Acme brand.

## Checks

On a preview deployment:

1. Open `/` and confirm the server-rendered heading.
2. Sign in with one method you enabled, including a passkey if the browser has an authenticator.
3. Create a note in one workspace and confirm another workspace cannot see it.
4. Call `GET /api/v1/notes` with an API key from `scripts/create-api-key.ts` and with a JWT from `GET /api/auth/token`.
5. Upload a file at `POST /api/bff/files` and confirm the object key starts with `tenants/<tenantId>/`.

## Local production build

```bash
npm run build
npm start
```

The build does not need a live database. Runtime routes that touch Postgres return 503 until `DATABASE_URL` is present.
