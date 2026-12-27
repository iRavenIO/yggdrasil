# Link

Goes to another page. For an action take [Button](../button/README.md).

```tsx
import { Link } from '@iraven/odin-ui';

export const Example = () => <Link href="/console/keys">Keys</Link>;
```

- `asChild` gives the style to the child, for the link of a router.
- `disabled` drops the address, keeps the focus stop and says `aria-disabled`.
- It is always underlined, so colour is not the only sign.

Used by: `shell/Banners.tsx`, `shell/states.tsx`, pages of `installer`, `trace` and `traces`, `Breadcrumbs`.

Test: `npx vitest run packages/ui/src/link/`.

Rules that hold for all components: [packages/ui](../../README.md).
