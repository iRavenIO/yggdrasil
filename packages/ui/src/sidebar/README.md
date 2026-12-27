# Sidebar

The navigation of the console, in groups, with a header and a footer.

```tsx
import { Sidebar } from '@iraven/odin-ui';

export const Example = () => (
  <Sidebar
    groups={[
      {
        id: 'access',
        label: 'Access',
        items: [{ id: 'keys', label: 'Keys', href: '/console/keys', current: true }],
      },
    ]}
  />
);
```

- `current` marks the present page with `aria-current`.
- A group may have no `label`. An item may carry an `icon` and a `badge`.
- Icons are lines of 18 px without a tile. The chosen place has the ground `chosen` and stronger words; only its icon has the main colour.
- From 760 to 899 it is a rail of icons: each name is there for a screen reader and is seen on hover and focus. `--rail` in `tokens.css` says where.
- `header` and `footer` sit above and below the list, outside the `nav`.
- `renderLink(item, children)` returns the link of a router with the children inside.
- Words: `labels.nav` (default "Main"), `loading`, `empty`.

Used by: `shell/Shell.tsx`.

Test: `npx vitest run packages/ui/src/sidebar/`.

Rules that hold for all components: [packages/ui](../../README.md).
