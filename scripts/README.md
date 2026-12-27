# Scripts

The checks of the repository and the generator of API types. Each is run from the repository root.

| File                    | Command                                | What it does                                                                                                                       |
| ----------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `gen-api.mjs`           | `npm run gen:api`, `npm run check:api` | makes types in `apps/console/src/api/generated` from [api](../api/README.md); the check fails when they differ                     |
| `check-tokens.mjs`      | `npm run check:tokens`                 | fails on a raw colour, size, space, radius, font, shadow or duration outside `tokens.css`, and on a name it does not have          |
| `old-look.json`         |                                        | the values and names of the look before, which `check-tokens.mjs` refuses in every file, also in `tokens.css` and `design/iraven/` |
| `token-exceptions.json` |                                        | what `check-tokens.mjs` lets stay, each with its reason, and the files still to rebuild                                            |
| `check-styles.mjs`      | `npm run check:styles`                 | builds the console and fails if it can make a style element                                                                        |
| `check-licences.mjs`    | `npm run check:licences`               | fails on a licence that is not allowed, and on a shipped file of a tool named in `licence-tools.json`                              |
| `build-mail.mjs`        | `npm run build`                        | makes `dist-mail/` from [mail](../mail/README.md); also for draupnir                                                               |
| `gen-mail-colors.mjs`   | `node scripts/gen-mail-colors.mjs`     | makes `mail/colors.json` from `tokens.css`; `mail.test.mjs` fails when it is stale                                                 |
| `e2e.mjs`               | `npm run e2e`                          | runs Playwright, or says why it did not                                                                                            |
| `second-try.mjs`        | in the tests on GitHub                 | names, in the summary of the run, the browser tests that passed only at their second try                                           |
| `second-try.test.mjs`   | `npx vitest run scripts`               | test of it, on small sample reports                                                                                                |
| `checks.test.mjs`       | `npx vitest run scripts`               | tests of the checks                                                                                                                |

`npm run check` runs types, lint and all checks above except `e2e`.

To copy the API descriptions that the products have committed, clone `heimdall`, `odin`, `huginn`, `saga` and `muninn` into one folder and give that folder:

```sh
node scripts/gen-api.mjs --from ..
```

Rules: a check ends with an error code when it fails, so that a build can stop on it.
