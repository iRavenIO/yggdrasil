# @iraven/odin-ui

The components and design tokens of the console. The console imports them; nothing here knows about the console or calls an API.

- [src](src/README.md): the components, one folder each, and `tokens.css`.
- [vite](vite/README.md): the build plugin that keeps style elements out of a bundle, and its check.
- `.storybook/`: the settings of Storybook.
- `package.json`: the exports `@iraven/odin-ui`, `@iraven/odin-ui/tokens.css`, `@iraven/odin-ui/vite` and `@iraven/odin-ui/vite/check`.

## Use

```tsx
import { Button } from '@iraven/odin-ui';

export const Save = () => <Button variant="primary">Save</Button>;
```

The application also imports `@iraven/odin-ui/tokens.css` once and runs Tailwind over the source of this package.

## Rules for all components

The README of each component says only what is special to it.

- Words: a component holds no word of its own except as an English default in its `labels` prop. Names, titles and messages come from the caller.
- Right to left: layout uses logical properties (start and end), and arrows turn round.
- Look: colours and sizes come from tokens in `src/tokens.css`. `npm run check:tokens` fails on a raw colour, size, space, radius, font, shadow or duration elsewhere, and on a name that the tokens do not have.
- The values are those of `design/iraven/`. `src/tokens.test.ts` fails when one differs: change the design first.
- Themes: light and dark, chosen by `data-theme` on the root element.
- Keyboard and screen readers: every control works by the keyboard, shows its focus and has a name. Colour is never the only sign.
- Long words wrap; nothing is cut off.
- State: a component with `value` and `onValueChange` is held by the caller; with `defaultValue` it holds its own.
- No style elements: the content security policy refuses them.

## Test

From the repository root:

```sh
npx vitest run packages/ui
npx vitest run packages/ui/src/button/
npm run storybook
```

`src/test/stories.test.tsx` runs every story through axe in both themes and needs a story named `German` with long words. The tests run in jsdom, which lays nothing out and computes no colours; `src/contrast.test.ts` checks the colour pairs. No component has been tested in a real browser by a script.
