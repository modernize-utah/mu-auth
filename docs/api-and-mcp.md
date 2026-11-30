# API and MCP

Both surfaces call `authenticateProduction` and then the note service. A missing database returns 503. A missing or unknown credential returns 401.

## Hono

The app is `createApi` in `src/server/api/create-api.ts`. Next mounts it at `src/app/api/v1/[[...route]]/route.ts` by passing the request to `app.fetch`.

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| `GET` | `/api/v1/notes` | | `{ notes }` for the credential's tenant |
| `POST` | `/api/v1/notes` | `{ "title": string, "body"?: string }` | `{ note }` and status 201 |

Validation failures return 400. The handler does not read a tenant id from the JSON.

Add a resource by adding a route on this Hono app and a test in `create-api.test.ts` that uses two credentials.

## MCP

`POST`, `GET`, and `DELETE` on `/mcp` are handled by `createMcpHandler` from `@modelcontextprotocol/server`. The handler is built per request, after authentication, and the tool closures capture that actor. The server is stateless, which fits Vercel.

Tools:

| Tool | Purpose |
| --- | --- |
| `notes_list` | List the actor's notes |
| `notes_create` | Create a note for the actor's tenant |

Point an MCP client at `https://<your-domain>/mcp` and send the same `Authorization` or `X-Api-Key` header you would send to Hono. The server does not accept an unauthenticated initialize call.

Register new tools in `createNotesServer` only when they call an existing service with the captured actor. Do not read `tenantId` from tool arguments.

## Errors

| Status | Meaning |
| --- | --- |
| 401 | No credential, bad credential, or JWT without a tenant |
| 400 | The note title or file name failed validation |
| 503 | `DATABASE_URL` or Blob is not configured |
| 409 | Browser session has no tenant, or the membership is gone |

409 is reserved for `/api/bff`. External clients get 401 when the JWT's user is no longer a member of `tenantId`.
