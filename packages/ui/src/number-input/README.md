# NumberInput

A number. For money take [MoneyInput](../money-input/README.md).

```tsx
import { Field, NumberInput } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Retries">
    <NumberInput min={0} max={5} onValueChange={(value) => value} />
  </Field>
);
```

- `onValueChange` gives `null` while the field is empty or holds no number.
- `min` and `max` are passed to the input; the component does not enforce them on typed text.

Used by: `PolicyEditor`.

Test: `npx vitest run packages/ui/src/number-input/`.

Rules that hold for all components: [packages/ui](../../README.md).
