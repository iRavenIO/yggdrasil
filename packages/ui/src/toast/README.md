# Toast

A short message about what just happened. For a message that must stay take [Banner](../banner/README.md).

```tsx
import { toast, Toaster } from '@iraven/odin-ui';

export const Example = () => (
  <>
    <button onClick={() => toast({ title: 'Saved', tone: 'success' })}>Save</button>
    <Toaster />
  </>
);
```

- Put one `Toaster` in the application. `toast` shows a message; `dismissToast(id)` removes it.
- A `danger` toast, and one with an `action` (such as Undo), stays until closed; the others leave by themselves.
- The tone is read out before the title (`toneLabel`).
- Alt+T moves the keyboard to the toasts.
- Words: `labels.notifications`, `labels.close`.
- Built on Sonner. The build removes its style element ([vite](../../vite/README.md)).

Used by: `shell/Shell.tsx`, `shell/write-failed.ts`.

Test: `npx vitest run packages/ui/src/toast/`.

Rules that hold for all components: [packages/ui](../../README.md).
