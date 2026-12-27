# Console

The web console of Odin, the workspace `@odin/console`. It is a React program built by Vite and served under `/console/` of an installation. It talks to the products Heimdall (sign-in), Odin, Huginn (models), Saga (traces) and Muninn (user data) on the same origin.

- [src](src/README.md): the source.
- [e2e](e2e/README.md): the test in a real browser.
- `index.html`: the one page.
- `public/`: the icons of the browser and `odin.webmanifest`. The icons are copies of `design/iraven/icon/`; a test compares them.
- `vite.config.ts`: the base path `/console/`, React, Tailwind, and the plugin that keeps style elements out of the bundle.
- `package.json`, `tsconfig.json`.

## Use

From the repository root:

```sh
npm run dev --workspace @odin/console
npm run build --workspace @odin/console
npx vitest run apps/console
```

The build goes to `apps/console/dist`. The vite config sets no proxy, so the dev server alone cannot reach the products.

## Depends on

[@iraven/odin-ui](../../packages/ui/README.md), React, React Router, TanStack Query, i18next and `oidc-client-ts`. The API types come from [api](../../api/README.md).

## Rules

- The content security policy refuses style elements. `npm run check:styles` fails if the bundle can make one.
- Every word comes from `src/locales`.
