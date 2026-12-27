# Chart parts

What all charts share. Not used on its own: take [LineChart](../line-chart/README.md), [BarChart](../bar-chart/README.md), [StackedBar](../stacked-bar/README.md) or [Sparkline](../sparkline/README.md).

- `parts.tsx`: the states (`ChartFrame`), the table for screen readers, the tooltip and the legend.
- `series.tsx`: the data types and the colours, dashes, markers and hatching.
- `plot.tsx`: the axes, the places of the points, and the reader that the keyboard, the pointer and a screen reader use.
- `Bars.tsx`: the one drawing behind BarChart and StackedBar.
- `charts.test.tsx`, `reading.test.tsx`, `numbers.test.tsx`, `isolation.test.tsx`: the tests. `charts.stories.tsx`: numbers that are hard to draw.
- Each line differs by colour and also by dashes and marker. Bars are flat, with a thin line of the ground between the parts of a stack; hatching is only for `tone: 'danger'`, as its second sign, and from the fifth series on. There are four colours, `data-1` to `data-4`, and eight of the others, so 32 differ. A stack draws the three largest and the sum of the rest. Red is given only by `tone: 'danger'`, for what failed or was refused.
- A series may have a `tone` (`quiet` the first colour, `danger` red) in place of its colour. BarChart and StackedBar take `marks` (`at`, which is the `id` of a point or else its label, and `words`): a numbered line at that place, the numbers above the bars and the words in a list above the chart, so that words never lie over a bar.
- Every chart takes `title`, `loading`, `error` (`code`, `message`, `requestId`), `format`, `formatAxis` (`value`, `step`: a shorter writing for the axis, with the digits that the step between two figures needs) and `labels` (`loading`, `empty`, `label`, `none`, `error`). `labels.label` heads the first column of the table.
- A value that is `null` or absent is not known. It is not drawn and is written "No value" (`labels.none`). Give 0 when it is 0.
- Two points may have the same label, as one hour of two days. Give them an `id`.
- To read a chart: Tab to it, then the arrow keys, Page Up, Page Down, Home and End; Escape closes the hint. It has the role of a slider, so a screen reader says each place and its values. The same numbers are in a table for screen readers.
- Zero is always on the axis. A bar that is not zero is at least 2 px high.
- The drawing is ours; `@visx/scale` and `@visx/shape` give the scales and the lines. Nothing is animated. Loading takes the height of the plot.
- The plot runs from left to right also on a right-to-left page. Values are isolated.

- `bare` on BarChart and StackedBar leaves out the list of marks and the legend: the page then says both itself.

Used by: the four chart components.

Test: `npx vitest run packages/ui/src/chart/`.

Rules that hold for all components: [packages/ui](../../README.md).
