# UnsavedBar

The bar "Not saved". It stays at the bottom of the window while a change waits, and says that calls still use the old state. For the review itself take [dialog](../dialog/README.md); for the effect of the change take [effect-panel](../effect-panel/README.md).

```tsx
import { UnsavedBar } from '@iraven/odin-ui';

export const Example = () => <UnsavedBar show onDiscard={() => {}} onReview={() => {}} />;
```

- `show` says whether a change waits. Keep the component mounted: its `status` region must be there before the words.
- "Discard" calls `onDiscard`; the focus goes back to where it was before it came into the bar.
- `children` is for what else must be read before saving, such as a change by somebody else.
- `labels` replaces `title`, `note`, `discard` and `review`.

Used by: the console's `shell/editing.tsx`.

Test: `npx vitest run packages/ui/src/unsaved-bar/`.

Rules that hold for all components: [packages/ui](../../README.md).
