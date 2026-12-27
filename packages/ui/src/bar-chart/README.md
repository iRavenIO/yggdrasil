# BarChart

Bars side by side, one for each series. To add the series up in one bar take [StackedBar](../stacked-bar/README.md). The drawing is in [chart](../chart/README.md).

```tsx
import { BarChart } from '@iraven/odin-ui';

export const Example = () => (
  <BarChart
    title="Requests per day"
    series={[{ key: 'ok', name: 'Succeeded' }]}
    data={[{ label: '1 May', values: { ok: 12 } }]}
  />
);
```

- `title` names the picture and the table that stands for it.
- `data[].values` is read by `series[].key`. A missing value is not known and has no bar.
- Loading, error, empty and `format`: see [chart](../chart/README.md).

Used by: no page yet.

Test: `npx vitest run packages/ui/src/chart/`.

Not finished: it has no test file of its own.

Rules that hold for all components: [packages/ui](../../README.md).
