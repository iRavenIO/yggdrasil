# SecretInput

Takes a secret to save, and never shows the saved one. To show a new secret once take [SecretOnce](../secret-once/README.md).

```tsx
import { Field, SecretInput } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="API key">
    <SecretInput saved onValueChange={(draft) => draft} />
  </Field>
);
```

- `saved` says that a value exists. The value is never passed in.
- The input is not controlled, because React copies a controlled value into an attribute that the page can read.
- `onValueChange` gives the typed text, and an empty text when the person keeps the old value.
- Words: `labels.saved`, `replace`, `keep`.
- A saved secret is a lock, its word and "Replace", never an empty field.

Used by: `pages/installer/ResourceStep.tsx`, `pages/models/Providers.tsx`.

Test: `npx vitest run packages/ui/src/secret-input/`.

Rules that hold for all components: [packages/ui](../../README.md).
