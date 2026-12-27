# Segmented

One of a few, all of them seen at once.

```tsx
import { Segmented } from '@iraven/odin-ui';

export const Example = () => (
  <Segmented
    label="Theme"
    options={[
      { value: 'system', label: 'System' },
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' },
    ]}
  />
);
```

- It is a group of radio buttons for a screen reader; the arrows move and Space chooses.
- One is always chosen.
- For parts of a page take [Tabs](../tabs/README.md), for many choices [Select](../select/README.md).

Used by: no page yet.

Test: `npx vitest run packages/ui/src/segmented/`.

Rules that hold for all components: [packages/ui](../../README.md).
