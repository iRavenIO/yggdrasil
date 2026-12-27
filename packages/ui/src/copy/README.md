# CopyButton

Copies a text and says whether the browser let it.

```tsx
import { CopyButton } from '@iraven/odin-ui';

export const Example = () => (
  <CopyButton text="rqs_1" label="Copy request id" copied="Copied" failed="Could not copy" />
);
```

- `label`, `copied` and `failed` are required. It has no English defaults.
- `variant` is that of `Button`.
- A browser has no clipboard on an address without TLS. The button then shows `failed`; `onFail` lets the caller select the text instead.
- The result is in a `status` region, so it is read out.

Used by: `pages/trace/Trace.tsx`, `ErrorState`, `SecretOnce`.

Test: `npx vitest run packages/ui/src/error-state/ packages/ui/src/secret-once/`.

Not finished: no test file or stories of its own.

Rules that hold for all components: [packages/ui](../../README.md).
