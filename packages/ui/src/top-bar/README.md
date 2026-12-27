# TopBar

The bar at the top, with three places: `start`, `center`, `end`.

```tsx
import { TopBar } from '@iraven/odin-ui';

export const Example = () => <TopBar start="Odin" center="Search" end="Account" />;
```

- It is a `header` element.
- It holds no words of its own. The places wrap on a narrow screen.

Used by: `shell/Shell.tsx`.

Test: `npx vitest run packages/ui/src/top-bar/`.

Rules that hold for all components: [packages/ui](../../README.md).
