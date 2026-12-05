# Portal status checklist

## Done

- [x] Start from the web-app-template stack: Next.js, Prisma, Better Auth, Tailwind, and the existing tenancy layer.
- [x] Model accounts and users as a many-to-many membership. Store each user's provider connections on the Better Auth account table.
- [x] Store an application session with the user, the authenticator, and the account. Keep that session separate from sessions for other accounts.
- [x] Let an account owner set the title, description, image, approved domains, callback URLs, and an optional email allowlist. Client id and client secret are issued with the account. Sign-in methods are portal-wide.
- [x] Offer username/password, email/password, email OTP, magic link, Google, Facebook, Instagram, X, Apple, LinkedIn, and GitHub. Social buttons appear only when that provider's credentials are set.
- [x] Implement the OAuth 2.1 authorization-code flow with required S256 PKCE, one-time codes, refresh-token rotation, userinfo, revocation, and discovery at `/.well-known/openid-configuration`.
- [x] Add unit tests for account rules, OAuth request rules, account configuration, and token issuance.
- [x] Create the Modernize Utah Vercel project `mu-auth`, connect a private Blob store, and connect Prisma Postgres (Vercel no longer offers a separate first-party Postgres product).
- [x] Set `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DATABASE_URL_POOLED`, `POSTGRES_URL`, `BLOB_READ_WRITE_TOKEN`, and `BLOB_STORE_ID` on production, preview, and development.
- [x] Apply the three Prisma migrations, including `20261127183000_portal_accounts`, to that database.
- [x] Commit the portal on `main` as `456fe9f`.
- [x] Regenerate the Prisma client. The current generated client does not include `PortalSession` and the other portal models.
- [x] Run typecheck, unit tests, and the public Playwright check, then fix what fails.
- [x] Replace the template home page and public header with the portal introduction and sign-in entry.
- [x] Point the signed-in navigation at Accounts, Directory, Sessions, and Profile. Those screens exist, and the app shell now links to them.
- [x] Verify sign-up, account creation, account settings, and an authorization-code login with PKCE in the browser.
- [x] Put `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and the provider credentials that should work in production on the Vercel project. Google credentials are stored for production, preview, and development.
- [x] Replace console-log email delivery in `src/server/auth/mailer.ts` before magic link and email OTP can work in production. Production sends through Resend.
- [x] Register Clocked In with `clocked-in-five.vercel.app` and `https://clocked-in-five.vercel.app/api/auth/callback/mu-auth`, then complete a code exchange against `/oauth/token`.
- [x] Rewrite `README.md` and `docs/authentication.md` so they describe this portal instead of the template.
- [x] Remove or hide the template notes, branding, and passkey paths that are not part of the portal.
- [x] Push `main` and deploy `mu-auth`.

## Left to do

- [x] No remaining portal checklist items.
