# DataTable

A table of records with sorting, selection, paging and a choice of columns. For a few fixed facts write a list instead.

```tsx
import { DataTable } from '@iraven/odin-ui';

interface Key {
  id: string;
  name: string;
}

export const Example = () => (
  <DataTable<Key>
    columns={[{ id: 'name', header: 'Name', cell: ({ row }) => row.original.name }]}
    rows={[{ id: 'key_1', name: 'Build server' }]}
    rowId={(row) => row.id}
    empty={{ title: 'No keys' }}
  />
);
```

- Columns are TanStack definitions with `id`, `header`, and optionally `sortKey`, `align`, `width`, `hideable`.
- Under 760 each row is a card. The first column is its title; another says its name before its value. `onCard` changes that: `title`, `state` (at the right of the title), `plain` (without its name), `end` (as plain, at the end of its line), `hidden`. It stays a table for a screen reader.
- `cell` is a function that is called, not a component: it uses no hooks, but an element in it may. So a control in a cell keeps its focus and its state when the columns are made anew.
- The table does not sort. `onSortChange` asks the caller to; only columns with `sortKey` can be sorted.
- `hasMore` and `onLoadMore` page by cursor: a button, and once by itself on reaching the end. A table that the page hides, or that has not drawn its last row, is not at its end. With `loadAtEnd={false}` only the button loads more: for lists where each page is recorded.
- Only rows in view are in the page, so 10,000 rows stay light.
- `storageKey` keeps the hidden columns in `localStorage`. A column with `offAtFirst` is hidden until it is chosen. `chooserIn` is the element of the page that takes the button "Columns"; without it the button stands above the table.
- `onRowOpen` makes rows open by a press or Enter; arrows move between rows. A press on a control inside a row does not open it.
- `cut` keeps long text on one line and cuts it to the room there is. The whole text is its tooltip and is written out while the row or the cell has the focus. Use it for names and never for numbers or a state. `cut: 'first'` gives way before the others where room is short; `cut: 'lines'` is a name on two lines at most.
- The frame ends on the line of a row: a row that does not fit whole waits below the end.
- `wideOnly` leaves a column out between a phone and 900, and `wideOnly: 'wide'` between a phone and 1180.
- `error` shows under the rows that are already there.
- `onRetry` puts "Try again" in the error.
- Words: `empty` is required; `labels.table`, `loading`, `loadMore`, `columns`, `selectAll`, `selectRow(id)`, `error`.
- `failure` takes `error`, `onRetry` and the words of the error as one.

A column marked `lesser` is left out on a narrow screen; the page says it under the first column there.

Used by: the list pages of `access`, `data`, `meter`, `models` and `traces`.

Test: `npx vitest run packages/ui/src/data-table/`.

Not finished: arrows move only among rows that are drawn. "Select all" selects the rows loaded so far.

The table is one card; on a phone each row is one. In a card it has no frame of its own.

Rules that hold for all components: [packages/ui](../../README.md).
