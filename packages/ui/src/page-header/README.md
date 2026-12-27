# PageHeader

The top of a page: its title, what it is and what can be done. It is the one `h1`. For a part of a page take [Section](../section/README.md).

```tsx
import { Button, PageHeader } from '@iraven/odin-ui';

export const Example = () => (
  <PageHeader title="Keys" description="Keys for programs." actions={<Button>Make a key</Button>} />
);
```

- After a navigation the console moves the focus to the `h1` in `main`.
- `PageTabs` gives every PageHeader within it the tabs of its place, which stand under the title.
- `breadcrumbs` goes above the title. `loading` shows the shape of what comes; `labels.loading` names it.

Used by: the pages of `access`, `meter`, `models`, `trace` and `traces`, `NotBuilt.tsx`, `shell/states.tsx`.

Test: `npx vitest run packages/ui/src/page-header/`.

Rules that hold for all components: [packages/ui](../../README.md).
