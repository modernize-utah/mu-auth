# Theming

Two layers of theme exist. They do different jobs.

## Light and dark

`next-themes` sets the `class` attribute on `html`. The default is dark, and the system preference is available. `ThemeToggle` switches between light and dark and exposes `aria-pressed`.

Surface colors live as CSS variables in `src/app/globals.css`. Components use `bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, and `border-border`. Do not add one-off hex colors on page backgrounds.

## Tenant brand

Each tenant stores:

- `brandPrimary` and `brandPrimaryForeground` as hex colors
- `radius` as a `rem` length up to `2rem`
- an optional `https` logo URL

`parseBrandInput` normalizes the colors and rejects the pair unless the contrast ratio is at least 4.5:1. The settings form uses the same function's contrast check and disables save when the pair fails. The server checks again on `PUT /api/bff/brand`.

`BrandStyle` prints a `<style>` tag that sets `--primary`, `--primary-foreground`, `--ring`, and `--radius` on `:root` and `:root.dark`. Values are passed through `parseBrandInput` first, so a stored value cannot break out of the declaration.

Public pages apply that tag when the host is `<slug>.<NEXT_PUBLIC_ROOT_DOMAIN>`. Signed-in branding is edited at `/app/settings` and stored on the tenant row.

Shadcn primitives already read these variables. A new component should too.
