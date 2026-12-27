# TraceTree

The spans of a trace as a tree, for the page of a trace.

- `TraceTree.tsx`: the tree, with a bar in every row for where the step stands in time (one axis from the first start to the last end); the part lost to tries that failed (`lost`, in ms) is in the colour of a warning. Branches below depth 2 are closed at first. Keys: up, down, home, end, left and right (mirrored right to left), Enter and space choose. A time and a cost are each isolated for right to left.
- A long name is cut, so that the time and the cost of a step always stay. The whole is its tooltip. On a phone, and beside the panel, the bar lies under the words. On a phone the name has a line of its own. After sixteen rows the list scrolls.
- `nodes.ts`: builds the tree from spans. Parents that are missing or in a circle do not stop it, and nothing recurses.
- `use-window.ts`: which rows are drawn; the live page uses it too.
- `TraceTree.stories.tsx`: the stories.

Rows have the height of a table row; a long name does not wrap, the tree scrolls. Tested by the page: `npx vitest run apps/console/src/pages/trace`.
