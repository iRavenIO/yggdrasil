# Picker parts

What Combobox, MultiSelect and the date pickers share. Not exported from `@iraven/odin-ui`.

- `PickerPopover.tsx`: a button that opens a panel, named by its `aria-label` or the `Field` label, and by what is chosen.
- `OptionList.tsx`: the searched list, `Results` (the list or what is said instead) and `byLabel`, which matches labels only.
- `OptionList` takes `name`, `options`, `chosen`, `onPick`, `loading` and `labels` (`search`, `empty`, `loading`, `chosen`).

Used by: `Combobox`, `MultiSelect`, `DatePicker`, `DateRangePicker`, `CommandMenu`.

Test: `npx vitest run packages/ui/src/combobox/ packages/ui/src/multi-select/`.

Not finished: no test file or stories of its own.

Rules that hold for all components: [packages/ui](../../README.md).
