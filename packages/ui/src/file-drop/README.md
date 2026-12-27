# FileDrop

Takes files by a button or by dropping them.

```tsx
import { Field, FileDrop } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Data file">
    <FileDrop
      accept={['.csv', 'application/json']}
      maxBytes={1_000_000}
      onFiles={(files) => files}
    />
  </Field>
);
```

- `accept` takes endings (`.csv`) and types (`image/*`).
- A refused file is named with the reason. Without `multiple`, more than one file is refused.
- The button opens the file chooser, so the keyboard works. A drop on a disabled box does nothing.
- `locale` formats sizes, in units of 1000.
- Words: `labels.choose`, `drop`, `loading`, `accepted(types)`, `limit(size)`, `refusedType(name)`, `tooLarge(name, size, limit)`, `onlyOne`.
- The checks are a help, not security: the server must check again.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/file-drop/`.

Rules that hold for all components: [packages/ui](../../README.md).
