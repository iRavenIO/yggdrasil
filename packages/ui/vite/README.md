# Build plugins

The content security policy of an installation allows styles from its own origin only, so a built bundle must not make a style element. Three kinds of library code would: the toasts (Sonner), the scroll lock behind dialogs, and Radix Select. CodeMirror has a second way to make one.

- `index.js`: the Vite plugin `noStyleElements()`. It rewrites those places during a build and stops the build if a new version of a library has moved one.
- `constructed-sheet.js`: the replacement for the scroll lock; it uses a constructed style sheet.
- `check.js`: `findStyleElements({ build, ... })` builds an application in memory and lists every module that can make a style element. `makesStyleElement(code)` judges one text.
- `index.d.ts`, `check.d.ts`, `constructed-sheet.d.ts`: types.

## Use

In `vite.config.ts`:

```ts
import { noStyleElements } from '@iraven/odin-ui/vite';

export default { plugins: [noStyleElements()] };
```

`npm run check:styles` runs the check over the console.

## Rules

The plugin works on a build only, not on the dev server. React is left out of the check: it makes a style element only for one that a module renders, and that module is then listed.

## Used by

`apps/console/vite.config.ts` and `scripts/check-styles.mjs`.

## Test

`npx vitest run packages/ui/src/no-style-elements.test.ts`
