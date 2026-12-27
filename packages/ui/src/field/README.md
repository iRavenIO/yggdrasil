# Field

The label, help text and error of one control. Wrap one control of this package in it.

```tsx
import { Field, Input } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Email address" help="We send the invitation here." error="Enter an address.">
    <Input type="email" />
  </Field>
);
```

- `context.ts` hands the id, the description and the invalid state to the control. Controls read it with `useControl`.
- Works with Input, Textarea, NumberInput, MoneyInput, SecretInput, TagInput, Select, Combobox, MultiSelect, the date pickers, Checkbox, Switch, Radio, Slider and FileDrop.
- KeyValueInput and CodeEditor name themselves; do not wrap them.
- `error` has the role `alert` and marks the control invalid.
- An error has a sign and the sentence. `wide` lets the field fill its box.

Used by: the forms of `access`, `installer`, `meter`, `models` and `traces`, and several components here.

Test: `npx vitest run packages/ui/src/field/`.

Rules that hold for all components: [packages/ui](../../README.md).
