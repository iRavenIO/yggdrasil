# Tooltip

A hint on hover and focus. What the person must know does not go here.

```tsx
import { IconButton, Tooltip } from '@iraven/odin-ui';

export const Example = () => (
  <Tooltip content="Copy the id">
    <IconButton label="Copy" icon="c" />
  </Tooltip>
);
```

- The child must be able to take the focus.
- `when` is asked before it opens: the rail shows names only where they are not seen.
- Escape hides it. `side` is `top` (default), `right`, `bottom` or `left`; these are physical sides.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/tooltip/`.

Rules that hold for all components: [packages/ui](../../README.md).
