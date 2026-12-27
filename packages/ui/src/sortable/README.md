# SortableList

A list whose order a member changes: by drag at the handle, or by the two buttons of a row. It is used by `PolicyEditor` and by the pages Rules and Guards.

Props: `items` (`id`, `name`), `label`, `onOrder(ids)`, `readOnly`, `children(item, index)` for the content of a row, and `labels` (`up`, `down`). The list keeps no order of its own.

Test with `npx vitest run packages/ui/src/sortable`.
