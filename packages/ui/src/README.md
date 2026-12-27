# Components

The components of the console, one folder each with the component, its stories and its test. `index.ts` is what other packages may use. `tokens.css` holds every colour, size, font, shadow and duration.

For a trace: `path`, `trace-tree`, `conversation`, `media-view`, `json-view`.

`state`, `notice`, `number-tile`, `empty-state`, `skeleton`, `segmented`, `toggle-chip`, `icon-tile` and `search-button` are the parts that the iRaven design added.

Rules: a component holds no word of its own except as an English default of its `labels` prop; layout uses logical properties; colours and sizes come from tokens. `test/stories.test.tsx` runs every story through axe in both themes and needs a story named `German`.

Test with `npx vitest run packages/ui`.
