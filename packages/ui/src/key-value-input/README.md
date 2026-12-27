# KeyValueInput

A list of key and value pairs. For plain words take [TagInput](../tag-input/README.md).

```tsx
import { KeyValueInput } from '@iraven/odin-ui';

export const Example = () => (
  <KeyValueInput label="Attributes" defaultValue={[{ key: 'team', value: 'blue' }]} />
);
```

- `label` names the group. It does not go in a `Field`.
- Keys are unique. To rename one, remove it and add the new one.
- Enter adds; Enter in an existing row does not send the form.
- Words: `labels.key`, `value`, `add`, `remove`, `duplicate`, `empty`.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/key-value-input/`.

Rules that hold for all components: [packages/ui](../../README.md).
