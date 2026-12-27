# Popover

A small panel beside a button. For a list of actions take [Menu](../menu/README.md), for a hint [Tooltip](../tooltip/README.md).

```tsx
import { Button, Popover } from '@iraven/odin-ui';

export const Example = () => (
  <Popover label="Columns" trigger={<Button>Columns</Button>}>
    Choose what to show.
  </Popover>
);
```

- `label` names the panel for a screen reader.
- Escape closes it and the focus returns. `open` and `onOpenChange` hold it from outside.
- `align="end"` sets it under the end of its button, for a button at the right of a page.

Used by: `DataTable`, `SavedViews`.

Test: `npx vitest run packages/ui/src/popover/`.

Rules that hold for all components: [packages/ui](../../README.md).
