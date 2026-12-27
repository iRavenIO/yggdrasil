# Overview

`/`: a sentence, what needs attention, then how things run.

- `Overview.tsx`: the page. `Part.tsx`: one part with its own loading, failure and old values. `queries.ts`: what is read.
- `items.ts`, `steps.ts`, `Attention.tsx`: the alerts as things to attend to.
- `words.ts`: who an item concerns, and a change in words. A subject without words is shown as it is.
- `figures.ts`, `Trend.tsx`: the four figures and the calls by hour. When the clock goes back, the hour that comes twice is one place that says so. The chart waits for the events, whose marks would push it down; the figures do not.
- `Lists.tsx`: the fullest ceilings, what changed and the first hour.

Test: `npx vitest run apps/console/src/pages/home`.
