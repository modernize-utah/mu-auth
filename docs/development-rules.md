# Development rules

## Test first

Write the failing test before the production code.

1. Add a Jest test that describes the new behavior, including the tenant that must not see the data.
2. Run `npm test` and confirm the new test fails for the reason you expect.
3. Implement the smallest change that makes it pass.
4. If the change is visible in the browser, add or extend a Playwright spec and run `npm run test:e2e`.

Do not merge a feature whose only coverage is a manual click.

## Build in layers

Finish each layer before the next one. A later layer may call the previous one. It does not reach around it.

1. **Schema.** Change `prisma/schema.prisma`, add a migration, and extend the row-level security policy. Every tenant-owned table has `tenant_id`, an index on it, `ENABLE ROW LEVEL SECURITY`, and `FORCE ROW LEVEL SECURITY`.
2. **Service.** Add a pure rule and a repository method. Unit-test the rule with a fake repository. Reject results whose `tenantId` does not match the actor.
3. **API and MCP.** Expose the service from Hono and, when an agent should call it, from `createNotesServer`. Both entry points receive an `Actor` from `authenticateRequest`. Add a route test that uses two tenants.
4. **Backend for frontend.** Add `/api/bff/...` for the browser. It uses the session from `requireSessionActor` and the same service. It does not accept an API key.
5. **Interface.** Add a query hook, then a view. The view talks to the backend-for-frontend. Public pages stay Server Components. Signed-in views stay client components.

## Tenancy

- Never trust a tenant id from the client.
- Never call `findUnique`, `update`, `delete`, or `upsert` on a tenant model. Those operations cannot always carry an extra tenant filter. Use `findFirst`, `updateMany`, and `deleteMany` through `withScope`.
- A new table is not done until `src/server/tenancy/tables.ts` and the migration both include it. The row-level security test reads the migration.

## Dependencies

Add a package only when a layer needs it. Users, sessions, and tenant data stay in Postgres. Files stay in Blob. Do not add a second auth library or a second database client.

## Secrets

Commit `.env.example` with empty or obvious placeholder values. Do not commit `.env.local`, API keys, database URLs, or `BETTER_AUTH_SECRET`. `NEXT_PUBLIC_` variables are visible in the browser. Only the app URL and the root domain belong there.
