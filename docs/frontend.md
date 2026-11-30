# Frontend

## Public pages

`src/app/page.tsx` is a Server Component. It renders real HTML for the heading, the layer cards, and the header. The brand style is a nested server component inside `Suspense` because it reads the `Host` header.

Add a new public page as a Server Component under `src/app`. Fetch public data on the server. Do not mark the page `"use client"` to read a tenant's private rows.

## Signed-in pages

`src/app/app/layout.tsx` is the gate. Pages under it render client views:

- `DashboardView`
- `NotesView`
- `SettingsView`

Those views use React Query hooks in `src/hooks`. The hooks call `/api/bff`. Loading, empty, and error states are part of the view, not an afterthought.

Zustand is for interface state that is not server data. `useUiStore` tracks whether the mobile navigation sheet is open. Do not put notes or the tenant id in Zustand.

## Layout

The public header is a row on `md` screens and a menu button plus a sheet below that. The app shell shows a sidebar from `md` up and the same sheet below that. Use the existing `Button`, `Card`, `Input`, `Label`, and `Sheet` primitives in `src/components/ui` before adding a new control.

Page width sits in `max-w-5xl` or `max-w-3xl` with horizontal padding. Stack sections in one column, then use `sm:grid-cols-2` when a pair of cards should sit side by side.

## Providers

`src/components/providers.tsx` wraps the tree in theme, then React Query. Sign-in calls the auth client in the browser. The server session check stays in the app layout and the backend-for-frontend.

## Fonts

Geist and Geist Mono come from `next/font`. `globals.css` names those families with literal strings inside `@theme inline`. Do not point `--font-sans` at `var(--font-sans)` or `var(--font-geist-sans)`. The first is circular. The second is not available when Tailwind parses the file.
