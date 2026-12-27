# Shell

The frame around every page: navigation, command menu, banners, theme, brand and the states of a page.

- `Shell.tsx`, `Banners.tsx`, `CommandMenu.tsx`, `nav.ts`: the frame.
- `actions.ts`, `things.ts`: the actions, objects and people that the command menu finds. Lists are read once somebody types; only people are asked for on the server.
- `useAsked.ts`: a dialog that the address opens with `?new=1`.
- `nav.ts` holds the places and their tabs. The column at the side shows the places; a phone has a bar at the bottom instead. A tab is an address.
- `control-words.ts`: the words of the controls of `@iraven/odin-ui` (tag lists, choices, dates), for the filters.
- `editing.tsx`: a change that is not saved: the bar, the review, undo, a change by somebody else, the question before leaving (`LeaveGuard`, also for a page with places of its own at one address).
- `TodayUse.tsx`: today's calls, cost, people and keys from the meter.
- `states.tsx`: loading, empty, error, no permission, not found.
- `theme.ts` keeps the member's choice of theme in this browser under `odin.theme`: `system` (also when nothing is kept), `light` or `dark`. With `system` the page follows the computer.
- `theme.ts`, `brand.ts`, `read.ts`, `write-failed.ts`: theme, brand, a read helper, the toast of a failed write.
- `shell.test.tsx`, `search.test.tsx`, `words.test.ts`: tests.
- `keys.test.ts`: every word the code asks for exists. A key built from parts, such as `page.trace.kind.${name}`, is listed there.

Every page uses it through `router.tsx`. Test: `npx vitest run apps/console/src/shell`.
