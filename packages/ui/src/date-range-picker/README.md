# DateRangePicker

A start day and an end day. For one day take [DatePicker](../date-picker/README.md).

```tsx
import { DateRangePicker, Field } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Period">
    <DateRangePicker value={null} onValueChange={(range) => range} />
  </Field>
);
```

- `onValueChange` gives a whole range or `null`. The end is never before the start; one day is a range.
- Two typed days are given together, on leaving the field or on Enter. A wrong one is said and stays to be put right; the range does not change. A look at the calendar does not hide the error.
- In the calendar the two days are put in order. A given value whose end is before its start is shown with an error.
- `maxDays` is the longest range, both ends counted.
- `locale`, `today`, `min`, `max`, `weekStartsOn` work as in DatePicker.
- What is chosen is said to a screen reader when it changes, with the number of days.
- Words: those of DatePicker, and `start`, `end`, `within`, `pickStart`, `pickEnd`, `endBeforeStart`, `noOpenDay`, `bothDays`, `tooLong`, `days`.

Used by: `pages/meter/Usage.tsx`, `pages/traces/Filters.tsx`, `FilterBar`.

Test: `npx vitest run packages/ui/src/date-range-picker/`.

Rules that hold for all components: [packages/ui](../../README.md).
