# The console

The source of the web console of Odin.

- `main.tsx`, `Root.tsx`, `App.tsx`: the start of the program.
- `router.tsx`: the one table of pages and their permissions.
- `permissions.ts`: which role holds which permission; `permissions.test.ts` and `permissions.spec.md` check it against the tables of the servers.
- `i18n.ts`, `language.ts`, `locales/`: every word, in English, Dutch, German and French.
- `api/`, `auth/`, `shell/`, `pages/`, `test/`: the client of the products, sign-in, the frame around a page, the pages, and test helpers.

Depends on `@iraven/odin-ui` (`packages/ui`) for components and tokens. Test with `npx vitest run apps/console`.
