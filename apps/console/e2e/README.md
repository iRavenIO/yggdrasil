# End-to-end test

A Playwright test of the console in a real browser, against a running installation.

`install.spec.ts` takes a fresh installation through the installer: it creates the first owner, signs in, passes every step and arrives at the console.

## Run

From the repository root:

```sh
ODIN_BASE_URL=https://odin.example.test ODIN_SETUP_CODE=your-code npm run e2e
```

`ODIN_BASE_URL` is the address of the installation without a path. `ODIN_SETUP_CODE` is its setup code. Without `ODIN_BASE_URL` the command prints that nothing was tested and ends well.

The test needs a fresh installation each time, because it creates the owner.

## Pages without an installation

`origin.spec.ts` checks that no page asks another origin. `pages.spec.ts` opens the pages of access, models and the platform at 320 px and wide (and some from right to left): nothing is cut off, no column heading is squeezed, and long values do not leave a column thin, the navigation is a closed menu at 320 px, every control is reached by Tab and dialogs work by keyboard. `charts.spec.ts` reads the two charts by keyboard at 320 px and wide, light, dark and from right to left, with invented numbers. `calendar.spec.ts` does the same for the calendar on usage and in the form of a key, in three languages, and checks the instants that are sent in four time zones. `signed-in.ts` serves the built console and signs a page in with a made-up session against made-up answers; use it for new pages.

`start.spec.ts` goes through the first call and the search by keyboard at 320 px and wide, light, dark and from right to left.

`past.spec.ts` tries a guard and a rule on invented past calls by keyboard, in the same widths and looks, and opens a trace from the list.
`whole.spec.ts` tries a whole call the same way: it checks the steps, the focus, axe, and that the body is in no address and no storage.

`data.spec.ts` opens the space of a user by keyboard in the same widths and looks, with names made to harm; then a download, a hundred thousand files, a table of two hundred columns, and a note that somebody else saved meanwhile.

`focus.spec.ts` uses by keyboard each kind of control that disappears when it is used, and checks where the focus goes.

`frame.spec.ts` checks at each width what the browser lays out: the sidebar, the rail from 760 to 899, the bar at the bottom of a phone and "All".

```sh
npm run build && npm run e2e:origin
```

Set `SHOTS` to a folder to get pictures.

The pages are measured without the room that they keep for a scroll bar: `signed-in.ts` takes it away, since its width depends on the system.

`before.spec.ts` checks nothing. It takes a picture of every page, light and dark, wide and narrow, with invented answers, to compare the look before and after a change. The normal run leaves it out. Build first; it takes long:

```sh
PICTURES=/tmp/pictures npx playwright test apps/console/e2e/before.spec.ts
```

## Rules

The unit tests of `vitest.config.ts` leave this folder out.

## Not finished

`install.spec.ts` has not been run yet.
