# Layers

The notes feature is the example. Copy its path for the next resource.

## 1. Schema

`prisma/schema.prisma` defines `Tenant`, `Membership`, `ApiKey`, `Note`, and `FileAsset`.

`prisma/migrations/20261124000000_init/migration.sql` creates the tables and the policies. After a schema change:

```bash
npm run db:migrate:dev
```

Then update the forced row-level security section in that new migration. See [tenancy-and-security.md](tenancy-and-security.md).

## 2. Service

`src/server/notes/notes-service.ts` takes a repository. Tests in `notes-service.test.ts` pass a fake repository, including one that leaks another tenant's row. The service throws `TenantScopeError` when that happens.

Brand checks live in `src/lib/brand.ts` so the server and the settings form share one contrast rule.

## 3. API and MCP

`src/server/api/create-api.ts` is the Hono app. `create-api.test.ts` creates a note with one credential and lists notes with another.

`src/server/mcp/create-notes-server.ts` registers `notes_list` and `notes_create`. The tools close over the actor that was authenticated for that request.

## 4. Backend for frontend

| Route | Use |
| --- | --- |
| `GET` and `POST /api/bff/notes` | Notes for the signed-in tenant |
| `GET` and `PUT /api/bff/brand` | Tenant brand |
| `POST /api/bff/files` | Private Blob upload |

These routes call `requireSessionActor`. They return 401 when nobody is signed in and 409 when the session has no tenant or the membership is gone.

## 5. Interface

| Path | Role |
| --- | --- |
| `src/hooks/use-notes.ts` | React Query for notes |
| `src/hooks/use-brand.ts` | React Query for branding |
| `src/stores/ui-store.ts` | Mobile navigation open state |
| `src/components/layout` | Public header and app shell |
| `src/components/views` | Overview, notes, and branding screens |
| `src/app/page.tsx` | Server-rendered home |
| `src/app/app` | Signed-in workspace |

A view does not import `src/server/db`. A hook does not import Prisma. A Server Component does not call React Query.
