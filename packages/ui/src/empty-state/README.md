# EmptyState

Nothing is here: a sentence and a button.

```tsx
import { Button, EmptyState } from '@iraven/odin-ui';

export const Example = () => (
  <EmptyState title="No keys yet." action={<Button>Create a key</Button>} />
);
```

- `title` says what comes here, `text` why, `action` is the one button that fills it.
- It is at least `--height-list` high and begins at the left.

Used by: `DataTable`.

Test: `npx vitest run packages/ui/src/empty-state/`.

Rules that hold for all components: [packages/ui](../../README.md).
