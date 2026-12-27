# ConfirmDialog

Asks before something is lost: the person types its name. For a question without that step take [Dialog](../dialog/README.md).

```tsx
import { Button, ConfirmDialog } from '@iraven/odin-ui';

export const Example = () => (
  <ConfirmDialog
    trigger={<Button variant="danger">Delete key</Button>}
    title="Delete key"
    description="Programs that use it stop working."
    name="build-server"
    onConfirm={async () => {}}
  />
);
```

- The button stays off until `name` is typed exactly.
- `onConfirm` runs once per press. On success the dialog closes. On a rejected promise it stays open; show the reason with `error`.
- Words: `labels.prompt(name)`, `confirm` (default "Delete"), `cancel`, `close`, `working`.

Used by: `pages/access/Keys.tsx`, `pages/access/Members.tsx`, `pages/models/common.tsx`, `SavedViews`.

Test: `npx vitest run packages/ui/src/confirm-dialog/`.

Rules that hold for all components: [packages/ui](../../README.md).
