# Path

The five stations every call passes: rule, guard on the question, ceiling, model, guard on the answer.
`Path.tsx` draws them small, for a row of a list, or large, for the page of a trace.

```tsx
import { Path } from '@iraven/odin-ui';

export const Example = () => (
  <Path
    label="Path of the call"
    stations={[{ id: 'rule', label: 'Rule', state: 'passed', words: 'passed' }]}
  />
);
```

- The signs work without colour: a full circle for what was passed (also `idle`: nothing was to be done), a ring for `unreached`, a pencil for `changed`, a triangle for `retried` and a cross for `stopped`.
- `words` says the state for a screen reader. It takes no words of its own.

Used by: `pages/trace/Trace.tsx`.

Test: `npx vitest run packages/ui/src/path/`.

Rules that hold for all components: [packages/ui](../../README.md).
