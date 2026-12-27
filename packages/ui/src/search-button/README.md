# SearchButton

Looks like a field and opens the command menu.

```tsx
import { SearchButton } from '@iraven/odin-ui';

export const Example = () => <SearchButton keys="Ctrl K" onClick={() => {}} />;
```

- `label` (default "Search or go to") is its name; `keys` is a hint for the eye.
- In the rail only its icon is seen.

Used by: `shell/Shell.tsx`.

Test: `npx vitest run packages/ui/src/search-button/`.

Rules that hold for all components: [packages/ui](../../README.md).
