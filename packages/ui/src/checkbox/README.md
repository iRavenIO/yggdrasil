# Checkbox

One yes or no that takes effect with a form. For a setting that takes effect at once take [Switch](../switch/README.md). For one of several take [Radio](../radio/README.md).

```tsx
import { Checkbox } from '@iraven/odin-ui';

export const Example = () => <Checkbox label="Share this view" defaultChecked={false} />;
```

- `label` is required and is the name of the box.
- `checked`, `defaultChecked` and `onCheckedChange` are those of the Radix checkbox. The state `indeterminate` shows a dash.
- Space ticks and clears it.
- `error` says under the box what is wrong with it.

Used by: `pages/access/Keys.tsx`, pages of `installer`, `meter` and `models`, `DataTable` and `SavedViews`.

Test: `npx vitest run packages/ui/src/checkbox/`.

Rules that hold for all components: [packages/ui](../../README.md).
