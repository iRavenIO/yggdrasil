# EffectPanel

A form with what its change does. The panel is a [side-panel](../side-panel/README.md): beside the form from 1180, behind a button from 760, under the form on a phone. For two panes without that meaning take [split](../split/README.md).

```tsx
import { EffectPanel } from '@iraven/odin-ui';

export const Example = () => (
  <EffectPanel title="What would happen" effect={<p>1,204 calls today.</p>}>
    The form
  </EffectPanel>
);
```

- `title` is the heading of the panel and its name for a screen reader.
- The form comes first for the keyboard and for a screen reader, at every width.
- The panel is not a live region: it changes with every key, and [unsaved-bar](../unsaved-bar/README.md) says that something waits.

Used by: the console's editors of a name, a rule, a guard and a ceiling.

Test: `npx vitest run packages/ui/src/effect-panel/`.

Rules that hold for all components: [packages/ui](../../README.md).
