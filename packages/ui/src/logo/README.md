# Logo

The logo of the installation: the customer's, or Odin's own when none is set. It is right for the theme it stands in, also inside a part of a page that has a theme of its own.

```tsx
import { Logo } from '@iraven/odin-ui';

export const Example = () => <Logo src="/logo.svg" srcDark="/logo-dark.svg" />;
```

- `src` is the customer's logo; `srcDark` the one for the dark theme. Without `srcDark`, `src` stands in both.
- Without `src` the raven is drawn, or with `shape="full"` the raven and the word "Odin".
- `small` is for a height of up to 32: the raven gets the thicker line of the design's small drawing.
- `label` is what a screen reader says. Leave it out where the name stands beside the logo.
- The lines are those of `design/iraven/logo/`; a test compares them. Do not change them here.

Used by: the sidebar of the console.

Test: `npx vitest run packages/ui/src/logo/`.

Rules that hold for all components: [packages/ui](../../README.md).

The iRaven raven mark was drawn for iRaven. © iRaven. It is not covered by the Apache licence of the code.
