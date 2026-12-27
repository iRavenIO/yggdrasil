# AppShell

The frame of the console: banners, side bar, main area, and where wanted a top bar or a bottom bar. There is one for the whole page. For two panes inside a page take [Split](../split/README.md).

```tsx
import { AppShell, Sidebar, TopBar } from '@iraven/odin-ui';

export const Example = () => (
  <AppShell sidebar={<Sidebar groups={[]} />} topBar={<TopBar start="Odin" />}>
    <h1>Members</h1>
  </AppShell>
);
```

- The ground of the side bar goes to the end of a long page; its places stay in the window.
- `banners` takes one [StatusLine](../status-line/README.md), for states of the whole installation. Its place of 32 px is always kept, so a title is at one height in every view.
- `topBar` is optional. `bottomBar` is shown only on a narrow screen and stays at the bottom.
- `BottomBar` is that bar: at most five places, of which one is "All" with the rest, and `onSearch` takes another.
- `elsewhere` on `BottomBar` says that the open place is not in the bar: "All" is then the chosen one.
- From 760 to 899 the side bar is a rail of 48 px.
- The first link jumps to the content and does not change the address, because a router reads it. `labels.skip` gives its words.
- On a narrow screen the side bar is not shown; see Narrow below.

Used by: `shell/Shell.tsx`.

Test: `npx vitest run packages/ui/src/app-shell/`.

Rules that hold for all components: [packages/ui](../../README.md).

## Narrow

Below `--breakpoint-md` (760 px) AppShell does not show the sidebar. Put `NavMenu` with the same navigation in the bottom bar or at the start of the top bar: a button that opens it over the page. `trigger` gives it another button.
