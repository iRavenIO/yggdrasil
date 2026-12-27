# Switch

On or off, taking effect at once. Inside a form that is sent later take [Checkbox](../checkbox/README.md).

```tsx
import { Switch } from '@iraven/odin-ui';

export const Example = () => (
  <Switch label="Passkeys" checked={false} onCheckedChange={(on) => on} />
);
```

- `label` is required.
- Space and Enter turn it on and off.
- The word of its state stands after the label: `labels.on` and `labels.off` (default "On", "Off"). A badge beside it would say it twice.
- `labelHidden` keeps the label for a screen reader only.

Used by: `pages/access/SignIn.tsx`, pages of `meter` and `models`, `Conversation`.

Test: `npx vitest run packages/ui/src/switch/`.

Rules that hold for all components: [packages/ui](../../README.md).
