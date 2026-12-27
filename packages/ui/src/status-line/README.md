# StatusLine

What holds for the whole installation, in one line above the page. For a message inside a page take [Banner](../banner/README.md).

- It shows the heaviest item, cut to one line. A press on its words opens all of them in full.
- Every item is told to a screen reader: a danger as `alert`, the others as `status`.
- [AppShell](../app-shell/README.md) keeps the place of this line also when it is empty, so a title never moves.

Used by: `shell/Banners.tsx`.

Test: `npx vitest run packages/ui/src/status-line/`.

Rules that hold for all components: [packages/ui](../../README.md).
