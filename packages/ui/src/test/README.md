# Tests for all components

- `setup.ts`: runs before every test file (`vitest.config.ts` names it). It cleans up after each test and gives jsdom what it lacks: `ResizeObserver`, `scrollIntoView` and sizes for virtual lists.
- `stories.test.tsx`: renders every `*.stories.tsx` in light and dark and runs axe. A component needs a story named `German` with long words.
- `not-cut.ts`: `cutBy(element)` lists elements with a class that would cut a long word. The German stories must give an empty list.
- `one-main.ts`: `mainButtons(element)` lists the main buttons that are seen at once. A story has at most one.
- `one-value.ts`: `twice(element)` lists elements with two classes for one thing, of which the style sheet would choose. The stories must give an empty list.
- `design.test.tsx`: what the design adds: the rail, the bar at the bottom, dialogs on a phone, the wait of the skeleton.

A new stories file is found by itself. From the repository root:

```sh
npx vitest run packages/ui/src/test/stories.test.tsx
```

Rules: the axe rules `color-contrast` and `region` are off here. jsdom computes no colours, and a story is only a piece of a page. `../contrast.test.ts` and `../theme.test.tsx` check colours.

Not finished: jsdom lays nothing out, so `cutBy` judges class names, not what is seen.
