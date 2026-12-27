# Skeleton

The shape of what comes, while it is on its way.

```tsx
import { Skeleton } from '@iraven/odin-ui';

export const Example = () => <Skeleton shape="table" label="Loading" />;
```

- `shape` is `lines` (default), `table`, `cards` or `chart`; `count` says how many.
- A table is a head and rows in a card; on a phone it is a card for each row, as the table itself.
- It is seen after 400 ms, so that what is quick does not flicker. The place is taken from the start, so that nothing moves.
- A screen reader hears `label` at once. With Reduce Motion the word is also shown.
- `label={null}` is for the second and later shapes on a page, so that "Loading" is said once.

Used by: `Card`, `Section`, `PageHeader`, `Sidebar`, `Steps`, `DataTable`, `NumberTile`, the charts.

Test: `npx vitest run packages/ui/src/skeleton/`.

Rules that hold for all components: [packages/ui](../../README.md).
