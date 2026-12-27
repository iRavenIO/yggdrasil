# Calendar

What [DatePicker](../date-picker/README.md) and [DateRangePicker](../date-range-picker/README.md) share. Nothing here is exported from `@iraven/odin-ui`; take one of those two.

| File            | Holds                                                                                    |
| --------------- | ---------------------------------------------------------------------------------------- |
| `Calendar.tsx`  | the month grid: react-day-picker with our look and our words                             |
| `DateField.tsx` | the fields to type in, the button of the calendar, the panel, the error                  |
| `date.ts`       | a date as text, `yyyy-MM-dd`, without time or zone; reading and writing it in a language |

```tsx
import { Calendar } from './Calendar';

export const Example = () => (
  <Calendar locale="en-GB" weekStartsOn={1} today="2026-05-04" onPick={(date) => date} />
);
```

- `weekStartsOn` is 0 for Sunday to 6. `firstDayOfWeek(locale)` finds it, with Monday when the browser cannot tell.
- `from` and `to` are the chosen day or the ends of a range. `min` and `max` limit the choice; `first` and `last` limit the days but not the months.
- Keys: arrows move by day and week, Home and End to the ends of the week, Page Up and Page Down by month, with Shift by year. A page past a limit goes to the nearest open day of that month; when there is none, that is said. Home and End past a limit do not move. Left and right turn round from right to left.
- Names come from `Intl` in the language of `locale`, so no language file of react-day-picker or date-fns is loaded. Its style sheet is not used.
- `readDate` takes a day as the language writes it, in figures or with the name of the month, and `yyyy-MM-dd`. The year has four figures.

Used by: `date-picker`, `date-range-picker`.

Test: `npx vitest run packages/ui/src/date-picker/ packages/ui/src/date-range-picker/`, and `apps/console/e2e/calendar.spec.ts` in a browser.

Rules that hold for all components: [packages/ui](../../README.md).
