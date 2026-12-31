# Testing

Jest covers units and component behavior. Playwright covers the rendered site. Write the test before the code, as described in [development-rules.md](development-rules.md).

## Jest

```bash
npm test
```

Config is `jest.config.ts` via `next/jest`. Tests sit next to the module as `*.test.ts` or `*.test.tsx`. `e2e/` is ignored.

Current coverage to copy:

| Test | Proves |
| --- | --- |
| `apply-scope.test.ts` | A query cannot name another tenant, and a slug lookup cannot select private columns |
| `authenticate.test.ts` | API keys and JWTs map to the tenant stored for that credential |
| `notes-service.test.ts` | A leaked row from another tenant is rejected |
| `create-api.test.ts` | Tenant A cannot read tenant B through Hono |
| `blob-path.test.ts` | Object keys stay under the tenant prefix |
| `rls.test.ts` | The migration forces row-level security on every tenant table |

Database tests are not part of `npm test`. The repository functions need a real Postgres with the migration applied. Use `npm run db:migrate` against a Neon branch before exercising them by hand or in a future integration job.

## Playwright

```bash
npx playwright install chromium webkit
npm run test:e2e
```

`playwright.config.ts` starts `npm run dev` unless a server is already running. Projects run in Desktop Chrome, Pixel 5, and an iPhone 15 in WebKit for the mobile OAuth and auth page specs. Specs that create people need the local mailbox described in [authentication.md](authentication.md).

Add a spec when a change alters navigation, a form, or an empty state. Assert the behavior: submit, see the new item, follow the link. A screenshot is not the assertion.

## Typecheck and lint

```bash
npm run typecheck
npm run lint
```

Both should pass before a branch is shared.
