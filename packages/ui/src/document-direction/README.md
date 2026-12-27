# DocumentDirection

Gives every component of Radix below it the direction of the document (`html dir`), and follows it when it changes. Used once, around the application (`apps/console/src/App.tsx`).

```tsx
import { DocumentDirection, Tabs } from '@iraven/odin-ui';

export const Example = () => (
  <DocumentDirection>
    <Tabs tabs={[{ id: 'a', label: 'A', content: 'One' }]} />
  </DocumentDirection>
);
```

- Why: Radix sets a direction of its own, so tabs, radios, sliders, menus and selects stay left to right without it.
- Depends on `radix-ui`.
- Test: `npx vitest run packages/ui/src/document-direction`.

Rules that hold for all components: [packages/ui](../../README.md).
