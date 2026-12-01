# Modernize Utah authentication portal

Shared sign-in for Modernize Utah applications. People create one identity here. Each application is an account with its own providers, approved domains, callback URLs, and sessions.

Applications sign users in with the OAuth 2.1 authorization-code flow. PKCE S256 is required. Access tokens and ID tokens are HS256 JWTs. Refresh tokens rotate, and reuse revokes that session.

## Start here

1. Copy `.env.example` to `.env.local` and fill in Postgres, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`.
2. Apply migrations with `npm run db:migrate`.
3. Run the app with `npm run dev`.

```bash
npm install
npm test
npm run dev
```

The public home page explains the portal and links to sign-in. How to sign in, register an application, and complete the authorization-code flow is published at `/documentation`. Signed-in pages are Accounts, Directory, Sessions, and Profile.

## Stack

- Next.js App Router on Vercel
- Prisma Postgres and forced row-level security
- Better Auth for the portal identity
- Vercel Blob for public files
- Tailwind CSS and shadcn/ui
- Jest and Playwright

The authentication contract is in [docs/authentication.md](docs/authentication.md). The remaining portal checklist is in [docs/plan.md](docs/plan.md).
