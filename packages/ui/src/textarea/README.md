# Textarea

Several lines of text. For code take [CodeEditor](../code-editor/README.md).

```tsx
import { Field, Textarea } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Note">
    <Textarea rows={3} />
  </Field>
);
```

- All `textarea` attributes pass through.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/textarea/`.

Rules that hold for all components: [packages/ui](../../README.md).
