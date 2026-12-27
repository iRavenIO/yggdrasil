# Divider

A line between things. It is for the eye only, unless you set `decorative={false}`.

```tsx
import { Divider } from '@iraven/odin-ui';

export const Example = () => <Divider orientation="horizontal" decorative={false} />;
```

- `orientation` is `horizontal` (default) or `vertical`.
- A vertical line sits at the start side, so it follows the reading direction.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/divider/`.

Rules that hold for all components: [packages/ui](../../README.md).
