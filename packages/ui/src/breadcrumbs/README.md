# Breadcrumbs

The way from the top to the present page. For switching between parts of one page take [Tabs](../tabs/README.md).

```tsx
import { Breadcrumbs } from '@iraven/odin-ui';

export const Example = () => (
  <Breadcrumbs
    items={[
      { id: 'keys', label: 'Keys', href: '/console/keys' },
      { id: 'one', label: 'Build server' },
    ]}
  />
);
```

- The last item is the present page: no link, and `aria-current="page"`.
- `renderLink(item)` returns the link element of a router. It must show the label itself.
- The arrows between items turn round in right to left text. `labels.nav` names the list.

Used by: no page yet. `PageHeader` has a `breadcrumbs` slot for it.

Test: `npx vitest run packages/ui/src/breadcrumbs/`.

Rules that hold for all components: [packages/ui](../../README.md).

`linkLast`: the items lead to the present page and do not hold it, so the last one is a link too.
