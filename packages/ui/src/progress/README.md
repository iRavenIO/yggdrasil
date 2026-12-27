# Progress

How far a task is. For loading a part of a page use the `loading` prop of that part.

```tsx
import { Progress } from '@iraven/odin-ui';

export const Example = () => <Progress label="Import" value={40} max={100} />;
```

- Without `value` the end is not known and it says "In progress" (`labels.unknown`).
- `value` is kept between 0 and `max`. `labels.value(percent)` words the number.
- `error` says why it stopped and colours the bar.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/progress/`.

Rules that hold for all components: [packages/ui](../../README.md).
