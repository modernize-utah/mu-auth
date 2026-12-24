# Tenancy and security

A tenant is one `tenants` row. Notes, API keys, OAuth clients and sessions, and memberships belong to that row. Users themselves live in the identity tables and are not tenant-scoped. A request is allowed to name exactly one tenant, and only after a credential has been checked.

## How a tenant id is chosen

| Caller | Source of the tenant |
| --- | --- |
| Browser | `session.activeTenantId`, then a membership check |
| JWT | Verified `tenantId` claim, then a membership check |
| API key | SHA-256 hash of the token, then `api_keys.tenant_id` |

The body, query string, and `X-Tenant` style headers are not accepted. If a caller sends a tenant id and it does not match the credential, `applyScope` throws.

## Two filters

Application code runs inside `withScope`:

- The transaction sets `app.tenant_id`, `app.user_id`, `app.tenant_slug`, or `app.api_key_hash` with `set_config(..., true)` so the value dies at the end of the transaction.
- `applyScope` adds the matching `where` or overwrites `data.tenantId`.

Postgres then applies the policies in the initial migration. `FORCE ROW LEVEL SECURITY` includes the table owner, which is the role Neon gives the app. A forgotten filter therefore returns nothing instead of every tenant.

Policies are permissive and OR together. That is why the API key policy is a separate `SELECT` policy that matches only the presented hash, and why the slug lookup matches only the requested slug. Neither policy is a way to list all tenants.

## What each scope may touch

| Scope | Allowed work |
| --- | --- |
| `tenant` | Read and write child rows for that tenant. Read or `updateMany` that tenant. |
| `user` | `find` memberships for that user id. This is how sign-in finds the user's workspace. |
| `slug` | `findFirst` the tenant, and the query select is forced to public columns. Provisioning uses it to check that a slug is free. |
| `api-key` | `findFirst` an unrevoked key with that hash. |
| `provision` | `create` a tenant whose id matches the scope. |

`findUnique`, `update`, `delete`, and `upsert` are rejected. Use `findFirst`, `updateMany`, and `deleteMany`.

## API keys

`generateApiKey` returns a `wak_` token. Store `hash` and `prefix`. Show the raw token once, from `scripts/create-api-key.ts`. Lookup compares hashes. A revoked key has `revoked_at` set and no longer matches the lookup policy.

## Files

Object keys must start with `tenants/<tenantId>/`. `assertTenantBlobPath` rejects `..` and any other tenant prefix. The only upload is an account image. The browser sends it with the account form to `/api/bff/accounts`, and the server checks the file's magic bytes and size before it writes `tenants/<tenantId>/logo.<ext>` with public access. The browser never receives a store token. An image stored in an older private store is served through `/api/account-images/[accountId]`.

## Slug lookup

The slug scope replaces `select` with public columns. Do not widen that select.

## Threats this does not solve

If application code sets `app.tenant_id` to the wrong but well-formed tenant, the database will obey it. Keep that assignment inside `withScope`, and keep `withScope` behind credential checks. Review any new raw SQL by hand. Raw SQL does not pass through `applyScope`.
