# Sparkline

The shape of one series in a small space, without axes. With axes take [LineChart](../line-chart/README.md).

```tsx
import { Sparkline } from '@iraven/odin-ui';

export const Example = () => (
  <Sparkline title="Requests, last week" data={[{ label: '1 May', value: 12 }]} />
);
```

- Zero is always on the scale. A value that is `null` leaves a gap.
- The numbers are in a table for screen readers; the picture is hidden from them.
- `labels.value` and `labels.label` head the table columns. States: see [chart](../chart/README.md).

Used by: no page yet.

Test: `npx vitest run packages/ui/src/chart/`.

Not finished: no test file of its own.

Rules that hold for all components: [packages/ui](../../README.md).
