# Menu

Actions behind one button. For choosing a value take [Select](../select/README.md).

```tsx
import { Button, Menu } from '@iraven/odin-ui';

export const Example = () => (
  <Menu
    trigger={<Button>Actions</Button>}
    items={[{ id: 'remove', label: 'Remove', danger: true, onSelect: () => {} }]}
  />
);
```

- `trigger` is a Button or an IconButton.
- Arrows move and go round, Escape closes, the focus returns.
- An item with `options` is a choice of one of several values, such as the theme. The chosen one has a check mark and is said to be chosen.
- Words: the item labels, `labels.loading`, `labels.empty`.

Used by: `shell/Shell.tsx`.

Test: `npx vitest run packages/ui/src/menu/`.

Rules that hold for all components: [packages/ui](../../README.md).
