# Combobox

One choice from a long list that the person searches. For a short list take [Select](../select/README.md). For several take [MultiSelect](../multi-select/README.md).

```tsx
import { Combobox, Field } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Owner">
    <Combobox options={[{ value: 'usr_1', label: 'Ada' }]} onValueChange={(value) => value} />
  </Field>
);
```

- The search matches labels only, never values, which may be ids.
- Name it with a `Field` or with `aria-label`.
- It opens, moves, finds, chooses and closes by the keyboard. Choosing closes it.
- Words: `labels.placeholder`, `options` (name of the list), `search`, `empty`, `loading`, `chosen`.

Used by: `FilterBar`.

Test: `npx vitest run packages/ui/src/combobox/`.

Rules that hold for all components: [packages/ui](../../README.md).
