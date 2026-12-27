# Stack

A column, or a row that wraps, with one space between the children.

```tsx
import { Button, Stack } from '@iraven/odin-ui';

export const Example = () => (
  <Stack direction="row" gap={2} align="center">
    <Button>Save</Button>
  </Stack>
);
```

- `gap` is a spacing step from 1 to 8 (default 4).
- Other `div` attributes pass through. It has no role.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/stack/`.

Rules that hold for all components: [packages/ui](../../README.md).
