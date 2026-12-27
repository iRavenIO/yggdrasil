# Slider

A number picked by sliding. To type an exact number take [NumberInput](../number-input/README.md).

```tsx
import { Slider } from '@iraven/odin-ui';

export const Example = () => (
  <Slider aria-label="Share" defaultValue={50} format={(value) => `${value} %`} />
);
```

- `format` writes the value on the page and for the screen reader.
- Arrows and Page keys move it, up to `min` and `max`.
- Name it with a `Field` or with `aria-label`.

Used by: `PolicyEditor`.

Test: `npx vitest run packages/ui/src/slider/`.

Rules that hold for all components: [packages/ui](../../README.md).
