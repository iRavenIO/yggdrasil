# Split

A wide pane and a narrow one. For the frame of the whole console take [AppShell](../app-shell/README.md).

```tsx
import { Split } from '@iraven/odin-ui';

export const Example = () => (
  <Split aside="Details" side="end">
    Main content
  </Split>
);
```

- `side` is where the narrow pane is: `end` (default) or `start`.
- On a narrow screen the panes stand one above the other.
- `labels.aside` names the narrow pane (default "Details").

Used by: no page yet.

Test: `npx vitest run packages/ui/src/split/`.

Rules that hold for all components: [packages/ui](../../README.md).
