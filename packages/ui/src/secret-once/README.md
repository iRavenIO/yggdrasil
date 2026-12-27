# SecretOnce

A new secret in a dialog, shown one time.

```tsx
import { SecretOnce } from '@iraven/odin-ui';

export const Example = () => <SecretOnce secret="example-secret" onClose={() => {}} />;
```

- It is open while `secret` is a text. Drop the secret in `onClose`.
- Only its own button closes it: not Escape, not a press outside.
- A closed secret is not shown again, even if the caller still passes it.
- If copying fails, the text is selected for copying by hand.
- Words: `labels.title`, `warning`, `secret`, `copy`, `copied`, `copyFailed`, `done`.

Used by: `pages/access/Keys.tsx`.

Test: `npx vitest run packages/ui/src/secret-once/`.

Rules that hold for all components: [packages/ui](../../README.md).
