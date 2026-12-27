# StackedBar

Bars with the series one on the other, to show parts and total. To compare series take [BarChart](../bar-chart/README.md).

```tsx
import { StackedBar } from '@iraven/odin-ui';

export const Example = () => (
  <StackedBar
    title="Tokens per day"
    series={[{ key: 'input', name: 'Input' }]}
    data={[{ label: '1 May', values: { input: 900 } }]}
  />
);
```

- Takes the props of BarChart.
- Of more than eight series it draws the largest seven and the sum of the others (`labels.others`). A series with a `tone` is always kept. The table has all.
- States and hatching: see [chart](../chart/README.md).

Used by: `pages/meter/Usage.tsx`.

Test: `npx vitest run packages/ui/src/chart/`.

Not finished: no test file of its own.

Rules that hold for all components: [packages/ui](../../README.md).
