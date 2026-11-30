# Accessibility

The target is WCAG 2.2 AA.

## What the template already does

- `html` has `lang="en"`.
- A skip link points at `#main`. Each page has one `main`.
- Navigation has an accessible name: `Primary`, `Mobile`, or `Application`.
- The current app link sets `aria-current="page"`.
- Icon buttons have `aria-label`. The theme toggle sets `aria-pressed`.
- Form fields use `Label` with `htmlFor`.
- Alerts use the shadcn alert, which has `role="alert"`.
- The mobile menu is a dialog sheet with a title.
- Brand colors are rejected below a 4.5:1 contrast ratio.
- The Next.js ESLint config includes `eslint-plugin-jsx-a11y`. shadcn primitives are built on Radix.

## What you add with a feature

- Name every control that does not have visible text.
- Keep a visible focus ring. The button styles already include `focus-visible:ring`.
- Do not convey state by color alone. Pair a color with text, as the branding preview does.
- Write an empty state and an error state in text.
- If a control opens a dialog, move focus into it and return focus on close. The sheet primitive does this.
- Run `npm run test:e2e`. The home spec fails when axe reports a violation.

## Playwright

`e2e/public.spec.ts` loads `/` on a desktop project and a Pixel 5 project, focuses the skip link, and runs axe. The sign-in spec expects the setup message when the database and auth secret are absent. After those are set locally, change that assertion to the sign-in form.
