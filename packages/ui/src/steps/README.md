# Steps

Where the person is in a task of several steps. It shows; it does not move between them.

```tsx
import { Steps } from '@iraven/odin-ui';

export const Example = () => (
  <Steps
    current="mail"
    steps={[
      { id: 'brand', label: 'Brand', done: true },
      { id: 'mail', label: 'Mail' },
    ]}
  />
);
```

- `current` is the id of the present step. Without `done`, the steps before it count as done.
- `failed` marks the present step.
- A screen reader is told the new step and the state of each one.
- Words: `labels.list`, `done`, `current`, `todo`, `failed`, `loading`, `position(step, of, label)`.

Used by: `pages/installer/Setup.tsx`.

Test: `npx vitest run packages/ui/src/steps/`.

Rules that hold for all components: [packages/ui](../../README.md).
