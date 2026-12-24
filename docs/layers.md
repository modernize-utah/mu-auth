# Layers

Accounts are the example for the signed-in portal. Notes are the example for the credential API and MCP. Copy the matching path for the next resource.

## 1. Schema

`prisma/schema.prisma` defines the tenant, membership, API key, note, OAuth, and identity tables.

`prisma/migrations/20261124000000_init/migration.sql` creates the tables and the policies. After a schema change:

```bash
npm run db:migrate:dev
```

Then update the forced row-level security section in that new migration. See [tenancy-and-security.md](tenancy-and-security.md).

## 2. Services and repositories

- `src/server/accounts` holds the account policy, repository, schemas, and members lookup.
- `src/server/sessions/portal-sessions.ts` lists and revokes portal sessions.
- `src/server/profile/profile-service.ts` builds the profile response. It only reads.
- `src/server/notes/notes-service.ts` takes a repository. `notes-service.test.ts` passes a fake one, including one that leaks another tenant's row, and the service throws `TenantScopeError`.

Request bodies are parsed with zod schemas next to the service, such as `src/server/accounts/schemas.ts`.

## 3. API and MCP

`src/server/api/create-api.ts` is the Hono app behind `/api/v1`. `create-api.test.ts` creates a note with one credential and lists notes with another.

`src/server/mcp/create-notes-server.ts` registers `notes_list` and `notes_create`. The tools close over the actor that was authenticated for that request.

## 4. Backend for frontend

| Route | Use |
| --- | --- |
| `GET` and `POST /api/bff/accounts` | List accounts, create one (JSON or multipart with an image) |
| `GET` and `PUT /api/bff/accounts/[accountId]` | Read and save one account, or rotate its secret |
| `GET /api/bff/directory` | Members of the active account |
| `GET` and `POST /api/bff/sessions` | List portal sessions, revoke one (204) |
| `GET /api/bff/profile` | The signed-in person, connections, passkeys, and factors |
| `GET` and `PATCH /api/bff/profile/factors` | Sign-in methods |

Handlers use the helpers in `src/server/http/bff.ts`:

- `withSessionActor` resolves the caller and returns 401 before the handler runs when nobody is signed in. `withAccountActor` also returns 503 when the database is not configured.
- `parseBody(request, schema)` reads JSON, or multipart with a `config` field and an optional `file`.
- `toErrorResponse` maps typed errors to a status. Every error body is `{ error, code? }`.

| Error | Status |
| --- | --- |
| `ValidationError` | 400 |
| `AccountAccessError` | 403 or 404 |
| `TenantScopeError` | 404, reported as `Not found` |
| `HttpError` | its own status |
| `StorageUnavailableError` | 503 |

## 5. Interface

| Path | Role |
| --- | --- |
| `src/lib/bff-client.ts` and `src/lib/bff-types.ts` | Fetch helper and shared response types |
| `src/hooks` | React Query hooks and small client hooks |
| `src/stores/ui-store.ts` | Mobile navigation open state |
| `src/components/layout` | Public header, app shell, tabs, and `FormField` |
| `src/components/accounts`, `profile`, `auth` | Feature components |
| `src/components/views` | One screen per route |
| `src/app/app` | Signed-in workspace |

A view does not import `src/server`. A hook does not import Prisma. A Server Component does not call React Query. ESLint enforces the first rule.
