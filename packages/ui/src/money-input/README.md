# MoneyInput

An amount typed in dollars and given in credits. A credit is one millionth of a dollar. For other numbers take [NumberInput](../number-input/README.md).

```tsx
import { Field, MoneyInput } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Ceiling">
    <MoneyInput value={12_500_000} onValueChange={(credits, error) => [credits, error]} />
  </Field>
);
```

- `value` is in credits. `onValueChange` gives `null` for an empty field (`error` is `null`) or for text it cannot read (`error` is `format`, `negative`, `decimals` or `large`).
- `money.ts` holds `parseDollars` and `formatDollars`. They work on the digits, with no floating point.
- Words: `labels.format`, `negative`, `decimals`, `large`, `currency`, `credits`.

Used by: `pages/meter` and `pages/models`.

Test: `npx vitest run packages/ui/src/money-input/`.

Rules that hold for all components: [packages/ui](../../README.md).
