# CommandMenu

A dialog to find a page or an action by typing. For the actions of one row take [Menu](../menu/README.md).

```tsx
import { CommandMenu } from '@iraven/odin-ui';

export const Example = () => (
  <CommandMenu
    groups={[{ heading: 'Pages', items: [{ id: 'keys', label: 'Keys', onSelect: () => {} }] }]}
  />
);
```

- Ctrl K opens and closes it, on a Mac Cmd K, unless `shortcut={false}`. Not with Shift or Alt, not while the key is held, and not over another dialog.
- `keywords` are other words that find an item, such as an id.
- `detail` says beside the label what an item is; it is not searched.
- `onQueryChange` gives what is typed, for a page that looks further than the given items.
- Arrows move, Enter chooses, Escape closes and the focus goes back.
- Words: `labels.title`, `search`, `empty`, `loading`.

Used by: `shell/CommandMenu.tsx`.

Test: `npx vitest run packages/ui/src/command-menu/`.

Rules that hold for all components: [packages/ui](../../README.md).
