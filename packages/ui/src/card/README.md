# Card

A framed part of a page. Without a frame take [Section](../section/README.md).

```tsx
import { Card } from '@iraven/odin-ui';

export const Example = () => (
  <Card title="Usage" description="This month">
    12 requests
  </Card>
);
```

- With a `title` it is a region of that name. Without one it is a plain box.
- `level` is the heading level, 2 (default) or 3.
- `loading` shows a [Skeleton](../skeleton/README.md) in place of the children; `labels.loading` names it.

Used by: no page yet.

Test: `npx vitest run packages/ui/src/card/`.

`in-card.ts`: `useFrame` gives a part the look of a card, or nothing where it stands in a card, a panel, a menu or a dialog. A card is never drawn in another.

Rules that hold for all components: [packages/ui](../../README.md).
