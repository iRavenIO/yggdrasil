# Tabs

Parts of one page, one at a time. For separate pages use links.

```tsx
import { Tabs } from '@iraven/odin-ui';

export const Example = () => <Tabs tabs={[{ id: 'members', label: 'Members', content: 'List' }]} />;
```

- Without `value` it opens `defaultValue`, else the first tab.
- Arrows, Home and End move, skip a disabled tab and go round.
- The row is one line. Where there is little room it scrolls in its own frame.
- `beside` takes controls of the same page. They stand in the row of the tabs, on a phone under them.
- Words: tab labels, `labels.list` (default "Sections"), `labels.empty`.
- The chosen tab is brought into view. `useChosenInView(at)` gives the ref that does it for a row of links with `tabList`.

Used by: `pages/access/Members.tsx`, pages of `meter`, `trace` and `traces`.

Test: `npx vitest run packages/ui/src/tabs/`.

Rules that hold for all components: [packages/ui](../../README.md).
