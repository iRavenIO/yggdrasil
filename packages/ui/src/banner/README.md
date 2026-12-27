# Banner

A message that stays on the page. For a message that leaves by itself take [toast](../toast/README.md). For a failed load take [ErrorState](../error-state/README.md).

```tsx
import { Banner, Button } from '@iraven/odin-ui';

export const Example = () => (
  <Banner tone="warning" title="Mail is not set up" actions={<Button>Set up mail</Button>}>
    Invitations cannot be sent.
  </Banner>
);
```

- `tone` is `info` (default), `success`, `warning` or `danger`. A danger has the role `alert`; the others have `status`.
- The tone is also said in words to a screen reader, so colour and icon are not the only sign. `labels.tone` replaces that word.
- `onDismiss` adds a close button named by `labels.dismiss`.
- `tones.ts` holds the tones; [toast](../toast/README.md) uses it too.

Used by: the pages of Data.

Test: `npx vitest run packages/ui/src/banner/`.

Rules that hold for all components: [packages/ui](../../README.md).
