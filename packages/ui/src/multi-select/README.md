# MultiSelect

Several choices from a searched list. For one take [Combobox](../combobox/README.md).

```tsx
import { Field, MultiSelect } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Models">
    <MultiSelect options={[{ value: 'mdl_1', label: 'small' }]} defaultValue={[]} />
  </Field>
);
```

- The list stays open while choosing. Chosen items are shown above with a remove button each.
- After removing, the focus goes to the next item.
- Words: `labels.placeholder`, `options`, `remove`, `none`, `count(n)`, `search`, `empty`, `loading`, `chosen`.

Used by: `FilterBar`.

Test: `npx vitest run packages/ui/src/multi-select/`.

Rules that hold for all components: [packages/ui](../../README.md).
