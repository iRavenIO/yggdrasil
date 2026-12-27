# LineChart

How one or more series change. For totals per step take [BarChart](../bar-chart/README.md).

```tsx
import { LineChart } from '@iraven/odin-ui';

export const Example = () => (
  <LineChart
    title="Latency"
    series={[{ key: 'p50', name: 'Median' }]}
    data={[{ label: '1 May', values: { p50: 120 } }]}
    format={(value) => `${value} ms`}
  />
);
```

- Lines differ by colour, dashes and marker.
- The line stops where a value is missing, and does not cross the gap.
- States: see [chart](../chart/README.md).

Used by: no page yet.

Test: `npx vitest run packages/ui/src/chart/`.

Not finished: no test file of its own.

Rules that hold for all components: [packages/ui](../../README.md).
