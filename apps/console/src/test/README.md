# Test helpers

What the tests of the console share. No program code imports this folder.

- `fake.ts`: a fake Heimdall on `msw`. `heimdall()` returns the server and a log, `signedIn()` a signed-in tab, `at(path)` a full address.
- `render.tsx`: `show(log, path, role)` renders the whole console at a path for a role. `around()` answers what the shell asks on every page. `record()` keeps what is sent, `failure()` answers an error, `accessible()` runs axe.
- `words.ts`: runs before every test file and fails a test that asks for a word that is missing from `en.json`.

## Use

In a test file under `pages/`:

```ts
// @vitest-environment jsdom
const { server, log } = heimdall();
beforeAll(() => server.listen());
server.use(...around());
const { user } = await show(log, '/keys', 'admin');
```

Import `heimdall` from `../../test/fake`, and `around` and `show` from `../../test/render`. See `../pages/access/Keys.test.tsx` for a whole file.

## Rules

`vitest.config.ts` names `words.ts` as a setup file. The colour contrast rule of axe is off, because jsdom computes no colours.

## Test

`npx vitest run apps/console`
