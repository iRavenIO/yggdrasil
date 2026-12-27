# Notice

A thing that needs attention: a state, a sentence and one button.

```tsx
import { Button, Notice, NoticeList, State } from '@iraven/odin-ui';

export const Example = () => (
  <NoticeList label="Needs attention">
    <Notice
      state={<State tone="danger">Refused</State>}
      title="Support has reached its ceiling for today"
      action={<Button>Raise the ceiling</Button>}
    />
  </NoticeList>
);
```

- It stands in a `NoticeList`, one card with a line between the notices.
- `level` makes the sentence a heading. Without it the sentence is a paragraph.
- Only the first notice may have the main button.
- The states stand in one column, so the sentences begin at one line. `plain` gives the sentence the normal weight.
- A message about the whole page is a [Banner](../banner/README.md).

Used by: no page yet; the overview takes it next.

Test: `npx vitest run packages/ui/src/notice/`.

Rules that hold for all components: [packages/ui](../../README.md).
