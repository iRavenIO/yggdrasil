# NumberTile

One number of a page, with its name over it and what it is compared with under it.

```tsx
import { NumberTile, NumberTiles } from '@iraven/odin-ui';

export const Example = () => (
  <NumberTiles>
    <NumberTile label="Calls" value="2,318" note="2,041 a week ago" />
  </NumberTiles>
);
```

- It stands in `NumberTiles`: four beside each other, two below 900.
- `value` is written out by the caller, with its unit.

Used by: no page yet; the overview takes it next.

Test: `npx vitest run packages/ui/src/number-tile/`.

Rules that hold for all components: [packages/ui](../../README.md).
