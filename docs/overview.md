# Overview

This repository is a template, not a finished product. Copy it when a new app needs the same shape.

## What is already decided

| Concern | Choice |
| --- | --- |
| Host | Vercel |
| Web app | Next.js, React, TypeScript |
| Public pages | Server Components |
| Signed-in pages | Client components that read the backend-for-frontend with React Query |
| Client UI state | Zustand |
| External HTTP API | Hono, mounted at `/api/v1` |
| Agent tools | MCP Streamable HTTP at `/mcp` |
| Database | Neon Postgres through Prisma |
| Files | Vercel Blob, private, prefixed by tenant |
| UI | Tailwind CSS, shadcn/ui, Lucide |
| Auth for people | Accounts in Postgres: password, social providers, email code, passkey, authenticator app |
| Auth for API and MCP | API key or JWT |
| Tests | Jest for units, Playwright plus axe for the browser |

## Request paths

People using the site:

1. Session cookie.
2. The layout loads the session and redirects when it is missing.
3. Browser code calls `/api/bff/*`, and those handlers check the session again.
4. The route uses the session's tenant, confirms the membership, and calls a service.

External clients:

1. `Authorization: Bearer <jwt>` or `X-Api-Key: wak_...`.
2. `/api/v1` or `/mcp` resolves that credential to a tenant.
3. The same note service used by the web app handles the call.

The browser does not call `/api/v1`. External clients do not use the session cookie.

## Where to read next

- [setup.md](setup.md) — install, link Vercel, provision Neon and Blob, and set the auth secret
- [development-rules.md](development-rules.md) — TDD and the order of work
- [layers.md](layers.md) — what each folder is allowed to do
- [tenancy-and-security.md](tenancy-and-security.md) — tenant isolation
- [authentication.md](authentication.md) — sign-in methods and machine credentials
- [api-and-mcp.md](api-and-mcp.md) — Hono and MCP
- [frontend.md](frontend.md) — rendering, data, and layout
- [theming.md](theming.md) — light, dark, and account images
- [accessibility.md](accessibility.md) — the accessibility bar
- [testing.md](testing.md) — Jest and Playwright
- [deployment.md](deployment.md) — Vercel
