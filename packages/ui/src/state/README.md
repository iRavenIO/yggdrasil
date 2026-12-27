# State

How something is: a sign and a word on the ground of its state.

```tsx
import { State } from '@iraven/odin-ui';

export const Example = () => <State tone="danger">Refused</State>;
```

- Five tones: `success`, `warning`, `danger`, `info`, `off`. Orange is not one of them.
- The word is always there. `icon` takes the place of the usual sign.
- Who asks for more contrast gets a line around it.
- `off` is for what is neither good nor bad: switched off, ended, revoked.

Used by: no page yet; the pages take it in the next tasks.

Test: `npx vitest run packages/ui/src/state/`.

Rules that hold for all components: [packages/ui](../../README.md).
