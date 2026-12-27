# Button

Something the person can do now. For going to another page take [Link](../link/README.md). For an icon without words take [IconButton](../icon-button/README.md).

```tsx
import { Button } from '@iraven/odin-ui';

export const Example = () => (
  <Button variant="primary" loading={false} onClick={() => {}}>
    Save
  </Button>
);
```

- `variant` is `primary`, `secondary` (default), `quiet` or `danger`.
- One main button (`primary`) in a view. `mainButtons()` in `test/one-main.ts` finds a second one; the test of the stories uses it.
- `buttonClass(variant)` gives the look to the link of a router.
- `type` is `button` unless you say `submit`, so a button does not send a form by surprise.
- `loading` shows a spinner, refuses presses and keeps the focus. `labels.loading` is read out.
- All other `button` attributes pass through.
- What cannot be pressed has one look: the ground `quiet`, the word in `text-3`, no line and no accent. `secondary` and `danger` have one shape: a line, stronger on a raised surface.

Used by: most pages and the shell, and many components here.

Test: `npx vitest run packages/ui/src/button/`.

Rules that hold for all components: [packages/ui](../../README.md).
