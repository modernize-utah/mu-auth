# Theming

## Light and dark

`next-themes` sets the `class` attribute on `html`. The default is dark, and the system preference is available. `ThemeToggle` switches between light and dark.

Surface colors live as CSS variables in `src/app/globals.css`. Components use `bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, and `border-border`. Do not add one-off hex colors on page backgrounds.

Use `text-link` for link-colored text. `--link` matches `--primary` in light mode and is lighter in dark mode, where the primary blue fails contrast on cards.

`--card-shadow` has a light and a dark value and is exposed as the `shadow-card` utility. The auth card uses it.

Long-form documentation uses the `.docs-prose` class in `globals.css` for lists, inline code, and tables. Use it instead of repeating arbitrary variants.

## Account images

Each account can show an image on sign-in and consent screens. It is an `https` URL or an upload stored in Blob. There is no per-tenant color theme. The `brand_primary`, `brand_primary_foreground`, and `logo_url` columns remain in the schema, but no screen shows them.

Shadcn primitives already read the theme variables. A new component should too.
