# Input

One line of text. For an amount take [MoneyInput](../money-input/README.md), for a number [NumberInput](../number-input/README.md), for a secret [SecretInput](../secret-input/README.md).

```tsx
import { Field, Input } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Name">
    <Input autoComplete="off" />
  </Field>
);
```

- All `input` attributes pass through.
- Name it with a `Field` or with `aria-label`.

Used by: the forms of `access`, `installer`, `meter` and `models`, and several components here.

Test: `npx vitest run packages/ui/src/input/`.

Rules that hold for all components: [packages/ui](../../README.md).
