# ToggleChip

A filter that is on or off.

```tsx
import { ToggleChip } from '@iraven/odin-ui';

export const Example = () => <ToggleChip label="Refused only" />;
```

- `pressed` and `onPressedChange`, or `defaultPressed`.
- On, it has a tick and the ground `chosen`; `aria-pressed` says it.
- `OpenChip` is the chip that opens a Popover: `words` says what it holds, `on` that it holds something. A long value is cut and stands whole in the tooltip.
- Idle, a chip has a line and no ground. `filterClass(on)` gives another element the same look.

Used by: the lists of traces, sessions and live, and the usage page.

Test: `npx vitest run packages/ui/src/toggle-chip/`.

Rules that hold for all components: [packages/ui](../../README.md).
