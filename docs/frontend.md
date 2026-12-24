# Frontend

## Public pages

`src/app/page.tsx`, `/sign-in`, `/sign-up`, `/oauth/authorize`, the documentation, and the legal pages are Server Components. They read the session or the sign-in context on the server and pass plain props to client panels.

Add a new public page as a Server Component under `src/app`. Fetch public data on the server. Do not mark a page `"use client"` to read private rows.

## Signed-in pages

`src/app/app/layout.tsx` is the gate. Pages under it render client views from `src/components/views`:

| Route | View |
| --- | --- |
| `/app`, `/app/new` | `AccountsView` |
| `/app/accounts/[accountId]/[section]` | `AccountSettingsView` |
| `/app/directory` | `DirectoryView` |
| `/app/sessions` | `SessionsView` |
| `/app/profile/[section]` | `ProfileView` |

A view composes feature components from `src/components/accounts`, `src/components/profile`, and `src/components/auth`. Keep a view thin: it picks the section, shows loading and error states, and hands data to those components.

## Data

Views read and write through React Query hooks in `src/hooks` (`use-accounts`, `use-sessions`, `use-directory`, `use-profile`). Each hook calls `bffFetch` from `src/lib/bff-client.ts`, which:

- sends JSON with `json`, or a `FormData` body built by `multipartBody(config, file)`
- returns `undefined` on 204
- throws `BffRequestError` with the server's `error`, the HTTP status, and an optional `code`

Response types live in `src/lib/bff-types.ts` and are shared with the route handlers. Query keys live in `src/lib/query-keys.ts`.

Zustand is for interface state that is not server data. `useUiStore` tracks whether the mobile navigation sheet is open.

## Forms and actions

- `FormField` in `src/components/layout/form-field.tsx` renders a label, an optional hint, and an error, and passes `id`, `aria-describedby`, and `aria-invalid` to its child control.
- `useAsyncAction` in `src/hooks` runs one async step at a time and turns a thrown error into `error` text. Auth screens use `useAuthAction`, which adds `navigate` and keeps the button pending while the browser leaves.
- `unwrap` in `src/lib/auth-flow.ts` turns a Better Auth `{ data, error }` result into data or a thrown error.
- Account images use `useImagePicker` with `AccountImageField`. Validation lives in `src/lib/account-image.ts` and is shared with the server.

## Auth screens

`AuthScreen`, `AuthCard`, `AuthNotices`, and `AuthCrossLink` in `src/components/auth/auth-screen.tsx` lay out sign-in, sign-up, and consent. The sign-in steps are a reducer in `src/components/auth/sign-in/sign-in-steps.ts`, and each step's form is in `sign-in-forms.tsx`. Method names and descriptions come from the copy maps in `src/lib/auth-factors.ts`, so sign-in, sign-up, and Profile use the same words.

## Layout

The public header is a row on `md` screens and a menu button plus a sheet below that. The app shell shows a sidebar from `md` up and the same sheet below that. Use the primitives in `src/components/ui` before adding a new control.

## Boundaries

ESLint rejects imports of `@/server/*` from `src/components`, `src/hooks`, `src/lib`, and `src/stores`. Server modules that must never reach the browser import `server-only`.

## Providers

`src/components/providers.tsx` wraps the tree in theme, then React Query. Sign-in calls the auth client in the browser. The server session check stays in the app layout and the backend-for-frontend.

## Fonts

Geist and Geist Mono come from `next/font`. `globals.css` names those families with literal strings inside `@theme inline`. Do not point `--font-sans` at `var(--font-sans)` or `var(--font-geist-sans)`. The first is circular. The second is not available when Tailwind parses the file.
