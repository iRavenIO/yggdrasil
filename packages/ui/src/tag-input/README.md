# TagInput

A list of short words the person types. For choices from a list take [MultiSelect](../multi-select/README.md); for pairs [KeyValueInput](../key-value-input/README.md).

```tsx
import { Field, TagInput } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Domains">
    <TagInput defaultValue={['example.com']} />
  </Field>
);
```

- Enter or a comma adds. Backspace in an empty field removes the last one.
- A tag that is already there is refused with words.
- Words: `labels.remove`, `duplicate`, `empty`.

Used by: `pages/access/SignIn.tsx`, `FilterBar`.

Test: `npx vitest run packages/ui/src/tag-input/`.

Rules that hold for all components: [packages/ui](../../README.md).
