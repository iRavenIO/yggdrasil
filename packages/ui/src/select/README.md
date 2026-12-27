# Select

One choice from a short list. With many choices take [Combobox](../combobox/README.md).

```tsx
import { Field, Select } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Role">
    <Select options={[{ value: 'reader', label: 'Reader' }]} defaultValue="reader" />
  </Field>
);
```

- An option value must not be empty.
- Arrows, typing to find, Enter and Escape work.
- Words: `labels.placeholder`, `empty`, `loading`.
- `viewport.css` holds the styles that Radix would put in a style element, which the content security policy refuses.
- `chip={{ on }}` gives it the shape of a filter; `on` says that it leaves something out.

Used by: the forms of `access`, `meter` and `models`, `FilterBar`, `PolicyEditor`.

Test: `npx vitest run packages/ui/src/select/`.

Rules that hold for all components: [packages/ui](../../README.md).
