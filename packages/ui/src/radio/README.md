# Radio

One of a few choices, all in view. For a long list take [Select](../select/README.md).

```tsx
import { Field, Radio } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Who may register">
    <Radio options={[{ value: 'invite', label: 'Invited people' }]} />
  </Field>
);
```

- Name the group with a `Field` or with `aria-label`.
- Tab reaches the group once; arrows move the choice.
- With no options it shows `labels.empty`.

Used by: `pages/installer/ResourceStep.tsx`, `pages/installer/SimpleSteps.tsx`.

Test: `npx vitest run packages/ui/src/radio/`.

Rules that hold for all components: [packages/ui](../../README.md).
