# SavedViews

Filters saved under a name, to open again. It stores nothing: the caller does.

```tsx
import { SavedViews } from '@iraven/odin-ui';

export const Example = () => (
  <SavedViews
    views={[
      { id: 'view_1', name: 'Errors', filter: 'status=error', shared: false, owner: 'usr_1' },
    ]}
    me="usr_1"
    onOpen={(view) => view}
    onSave={async () => {}}
    onDelete={async () => {}}
  />
);
```

- `onSave` gets `name` and `shared`; the caller adds the current filter. A rejected promise keeps the typed name; show why with `error`.
- Only the owner (`me`) sees the delete button, and must type the name.
- Words: `labels.views`, `loading`, `empty`, `shared`, `name`, `share`, `save`, `delete(name)`, `deleteText(name)`, `confirm`.

Used by: `pages/traces/Views.tsx`.

Test: `npx vitest run packages/ui/src/saved-views/`.

Rules that hold for all components: [packages/ui](../../README.md).
