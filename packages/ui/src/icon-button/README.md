# IconButton

A button that shows only an icon. If there is room for words take [Button](../button/README.md).

```tsx
import { IconButton } from '@iraven/odin-ui';

export const Example = () => <IconButton label="Close" icon="x" onClick={() => {}} />;
```

- `label` is required: it names the button for a screen reader and shows on hover.
- `variant` is `quiet` unless you say otherwise. Other props are those of Button.
- Hide the icon from screen readers (`aria-hidden`).

Used by: `shell/Shell.tsx`, `Banner`, `Calendar`, `Dialog`, `KeyValueInput`, `MultiSelect`, `SavedViews`, `TagInput`.

Test: `npx vitest run packages/ui/src/icon-button/`.

Rules that hold for all components: [packages/ui](../../README.md).
