# Web app template

A starter for multi-tenant web apps on Vercel.

Public pages render on the server. Signed-in pages load their data in the browser. External clients use a Hono API or the MCP server, with an API key or a JWT. Postgres row-level security is forced on every tenant table.

## Start here

1. Read [docs/setup.md](docs/setup.md) and copy `.env.example` to `.env.local`.
2. Read [docs/development-rules.md](docs/development-rules.md) before adding a feature.
3. Build through the layers in [docs/layers.md](docs/layers.md).

```bash
npm install
npm test
npm run dev
```

The app runs without credentials. Public pages render, and sign-in explains which values are still missing. Accounts, the database, and file upload start working after the services in the setup guide are connected.

## Stack

- Next.js App Router on Vercel, with Cache Components
- React Query and Zustand
- Hono at `/api/v1` and an MCP server at `/mcp`
- Neon Postgres, Prisma, and forced row-level security
- Vercel Blob for private tenant files
- Tailwind CSS, shadcn/ui, and Lucide
- Accounts in Postgres for Google, email and password, magic link, email code, and passkeys
- Jest and Playwright
