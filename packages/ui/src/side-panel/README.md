# SidePanel

A part of a page with a panel beside it.

```tsx
import { SidePanel } from '@iraven/odin-ui';

export const Example = () => (
  <SidePanel title="This step" panel={<p>It took 1.9 s.</p>}>
    The steps
  </SidePanel>
);
```

- From 1180 the panel stands beside the part. From 760 to 1179 it is closed, and a button with its title opens it as a drawer. On a phone it stands under the part.
- Beside a long part the panel stays in the window and scrolls by itself.
- `open` and `onOpenChange` let the part open it too, for a list whose chosen row the panel shows.
- With `buttonInside` the panel draws no button of its own; put `PanelButton` in the head of the part.
- `--panel` in `tokens.css` says at which widths it is closed.
- The part keeps its state when the window changes. The panel does not: it is drawn anew.
- For a form with what its change does take [effect-panel](../effect-panel/README.md).

Used by: the page of a trace, and EffectPanel.

Test: `npx vitest run packages/ui/src/side-panel/`.

Rules that hold for all components: [packages/ui](../../README.md).
