# Section

A titled part of a page, without a frame. With a frame take [Card](../card/README.md).

```tsx
import { Section } from '@iraven/odin-ui';

export const Example = () => (
  <Section title="Invitations" level={2}>
    None
  </Section>
);
```

- `level` is 2 (default) or 3. The section is a region named by its title.
- `Heading.tsx` is the head shared by PageHeader, Section and Card. `Loading.tsx` is the shape of what comes, with words.
- `loading` replaces the children; `labels.loading` names it.

Used by: `Card`, `PageHeader`, `Sidebar` and `Steps` use its parts. No page uses `Section` itself yet.

Test: `npx vitest run packages/ui/src/section/`.

Rules that hold for all components: [packages/ui](../../README.md).
