# Drawer

A dialog at the side of the screen, for one row of a table. In the middle of the screen take [Dialog](../dialog/README.md).

```tsx
import { Button, Drawer } from '@iraven/odin-ui';

export const Example = () => (
  <Drawer side="end" title="Key" trigger={<Button>Open</Button>}>
    Details
  </Drawer>
);
```

- Takes the props of Dialog, and `side`: `end` (default) or `start`. Start and end follow the reading direction.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/drawer/`.

Rules that hold for all components: [packages/ui](../../README.md).
