# PolicyEditor

How a request picks among routes: in order, split by weight, cheapest, fastest or most stable.

```tsx
import { PolicyEditor } from '@iraven/odin-ui';

export const Example = () => (
  <PolicyEditor
    policy="split"
    candidates={[{ id: 'rt_1', label: 'small', priority: 1, weight: 100 }]}
    retries={1}
    onChange={(value) => value}
  />
);
```

- Each value with its unit is a word: `labels.costValue`, `speedValue`, `failureValue`, `weightValue`. Each is isolated for right to left.
- It holds no state: give back the new `policy`, `candidates` and `retries` from `onChange`.
- A split is always given with whole weights that sum to 100 (`weights.ts`).
- In order: drag, or the up and down buttons.
- `estCredits`, `avgMs`, `failShare` (0 to 1) and `state` are shown, not set. `retries` shows only when given, from 0 to 5.
- `labels` replaces every word; see `PolicyLabels`.

Used by: `pages/models/Models.tsx`, `pages/models/Names.tsx`.

Test: `npx vitest run packages/ui/src/policy-editor/`.

Not finished: the units `ms` and `%` cannot be replaced, and `estCredits` is printed as a bare number.

Rules that hold for all components: [packages/ui](../../README.md).

The order is changed with `SortableList`, in `priority` and in `split` (where it places what follows the first). Each weight has a slider and a number field.
