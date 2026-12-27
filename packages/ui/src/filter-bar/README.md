# FilterBar

The filters of a list, kept in the address. For one filter use its control alone.

```tsx
import { FilterBar, useUrlFilters, type FilterDef } from '@iraven/odin-ui';

const defs: FilterDef[] = [{ key: 'name', label: 'Name', kind: 'text' }];

export function Example() {
  const [value, set] = useUrlFilters<{ name?: string }>(defs);
  return <FilterBar defs={defs} value={value} onChange={set} />;
}
```

- `kind` is `text`, `select`, `multi`, `date_range`, `number_range`, `user`, `group` or `tags`. `user` and `group` without `options` take a typed id.
- `columns` (1 or 2) gives all fields equal columns that fill the width. With `clearedByPage` the page has the button that clears them.
- `useUrlFilters` (`filters.ts`) needs a router. It leaves other parts of the query string alone, skips what it cannot read, and adds no history entry for the same value.
- Text and numbers are sent on Enter or on leaving the field.
- Clearing gives the focus to the first filter and is said (`labels.cleared`).
- Declare `defs` outside the component so that they stay the same.
- Words: `labels.filters`, `any`, `clear`, `cleared`, `from`, `to`, and those of the controls within: `tags`, `select`, `multi`, `combobox`, `date`. A `tags` filter says its own words for an empty list with `empty` in its definition.

Used by: `pages/traces/Filters.tsx`, `pages/meter/Usage.tsx`.

Test: `npx vitest run packages/ui/src/filter-bar/`.

Not finished: `labels` does not reach the controls inside, so their own words stay the English defaults.

Rules that hold for all components: [packages/ui](../../README.md).
