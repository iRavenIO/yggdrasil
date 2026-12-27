# Dialog

A short task in the middle of the screen. To keep a table in view beside it take [Drawer](../drawer/README.md). To confirm a loss take [ConfirmDialog](../confirm-dialog/README.md).

```tsx
import { Button, Dialog } from '@iraven/odin-ui';

export const Example = () => (
  <Dialog title="Invite" trigger={<Button>Invite</Button>} footer={<Button>Send</Button>}>
    One person at a time.
  </Dialog>
);
```

- `title` is required and names the dialog.
- Give `trigger`, or hold it with `open` and `onOpenChange`. In both cases the focus returns to where it was (`use-return-focus.ts`).
- The focus stays inside. Escape, the close button and a press outside close it.
- `dismissible={false}` removes all three. `labels.close` names the button.
- Under 760 it stands at the bottom and fills the width, a Drawer too.
- `Modal` in `Dialog.tsx` is shared with Drawer.
- The head and the foot stay and the body scrolls; it is never taller than the screen. So the buttons go into `footer`, also those of a form: `<Button type="submit" form={id}>`.
- `labels.cancel` puts a button of that name before the others, which closes it.

Used by: `pages/access/Keys.tsx`, `pages/access/Members.tsx`, `pages/models/common.tsx`, `ConfirmDialog`, `SecretOnce`, `CommandMenu` (the focus hook only).

Test: `npx vitest run packages/ui/src/dialog/`.

Rules that hold for all components: [packages/ui](../../README.md).
