# DatePicker

One day. For a start and an end take [DateRangePicker](../date-range-picker/README.md).

```tsx
import { DatePicker, Field } from '@iraven/odin-ui';

export const Example = () => (
  <Field label="Works until">
    <DatePicker min="2026-05-01" onValueChange={(date, problem) => [date, problem]} />
  </Field>
);
```

- The value is `yyyy-MM-dd`, or empty for none.
- The day is typed or chosen from the calendar. A typed day is given at each letter. What is not a possible day is given as empty with a `problem` (`noSuchDay`, `tooEarly`, `tooLate`): a form must not take it for "no day". The error is shown on leaving the field and on Enter, which then does not send the form.
- On leaving, the day is written in the medium form of the language, so that 3/4 cannot be misread.
- `locale` defaults to the browser language and gives names, format and first day of the week. `today` defaults to the reader's own day.
- Keys in the grid: see [Calendar](../calendar/README.md). The focus returns to the button of the calendar.
- `min` and `max` take a day, or a function that is asked each time: `max={() => today()}` holds after midnight too. A year before 1900 is no date.
- Words: `labels.calendar`, `previousMonth`, `nextMonth`, `clear`, `today`, `chosen`, and with a day or an example to put in: `example`, `noSuchDay`, `tooEarly`, `tooLate`, `noOpenDay`.

Used by: `pages/access/Keys.tsx`.

Test: `npx vitest run packages/ui/src/date-picker/`.

Rules that hold for all components: [packages/ui](../../README.md).
