// The month grid of DatePicker and DateRangePicker: react-day-picker with our look and our words.
import { say } from '../say';
import { addMonths, addYears } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Direction } from 'radix-ui';
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { DayPicker, type ChevronProps, type Matcher } from 'react-day-picker';
import { focusRing, wrap } from '../classes';
import { cn } from '../cn';
import { dateFormat, parsePlain, toPlain, type PlainDate, type WeekDay } from './date';

export interface CalendarProps {
  locale: string;
  weekStartsOn: WeekDay;
  today: PlainDate;
  min?: PlainDate | undefined;
  max?: PlainDate | undefined;
  /** Days before or after these cannot be chosen now, but their months can be looked at. */
  first?: PlainDate | undefined;
  last?: PlainDate | undefined;
  /** Whether two ends are chosen, or one day. */
  range?: boolean;
  /** The chosen day, or the ends of the range; the start alone while the end is not chosen. */
  from?: PlainDate | undefined;
  to?: PlainDate | undefined;
  onPick: (date: PlainDate) => void;
  labels?: {
    previousMonth?: string | undefined;
    nextMonth?: string | undefined;
    today?: string | undefined;
    chosen?: string | undefined;
    start?: string | undefined;
    end?: string | undefined;
    within?: string | undefined;
    noOpenDay?: ((month: string) => string) | undefined;
  };
}

function Chevron({ orientation }: ChevronProps) {
  const Icon = orientation === 'right' ? ChevronRight : ChevronLeft;
  return <Icon aria-hidden className="size-4" />;
}
const components = { Chevron };

const move = cn(
  'inline-flex min-h-control min-w-control shrink-0 items-center justify-center rounded-full hover:bg-quiet-hover aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
  focusRing,
);
const end =
  '[&>button]:border-line-control [&>button]:bg-chosen [&>button]:font-semibold [&>button]:text-text [&>button]:underline';
const classNames = {
  month: 'flex min-w-0 flex-wrap items-center gap-1',
  button_previous: move,
  button_next: move,
  month_caption: cn('flex-1 text-center font-semibold', wrap),
  month_grid: 'w-full table-fixed border-collapse',
  weekday: 'text-small font-medium text-text-muted',
  // The same height with a day and without one.
  day: "p-0 empty:before:block empty:before:min-h-control empty:before:content-['']",
  day_button: cn(
    'min-h-control w-full rounded-row border border-transparent text-body hover:bg-quiet-hover disabled:cursor-not-allowed disabled:line-through disabled:opacity-60',
    focusRing,
  ),
  today: '[&>button]:border-line-control [&>button]:font-semibold',
  // Not by the colour alone: an end is underlined, and lines run along the days between.
  range_start: end,
  range_end: end,
  range_middle: '[&>button]:rounded-none [&>button]:border-y-line-control [&>button]:bg-quiet',
};

export function Calendar({
  locale,
  weekStartsOn,
  today,
  min,
  max,
  first,
  last,
  range = false,
  from,
  to,
  onPick,
  labels,
}: CalendarProps) {
  const dir = Direction.useDirection();
  const date = (day: PlainDate | undefined) => parsePlain(day);
  const [start, stop] = [date(from), date(to)];
  const opened = from ?? today;
  const shown = min && opened < min ? min : max && opened > max ? max : opened;

  const [month, setMonth] = useState(date(shown) ?? new Date());
  const [goal, setGoal] = useState<PlainDate>();
  const [note, setNote] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (goal) grid.current?.querySelector<HTMLElement>(`[data-day="${goal}"] button`)?.focus();
  }, [goal]);

  const outside: Matcher[] = [];
  for (const day of [min, first]) if (date(day)) outside.push({ before: date(day)! });
  for (const day of [max, last]) if (date(day)) outside.push({ after: date(day)! });

  const write = (options: Intl.DateTimeFormatOptions) => (day: Date) =>
    dateFormat(locale, options).format(day);
  const caption = write({ month: 'long', year: 'numeric' });
  const full = write({ dateStyle: 'full' });
  /** The day, then what it is: a screen reader says nothing of a colour. */
  const name = (day: Date) => {
    const one = toPlain(day);
    const words = [full(day)];
    if (one === today) words.push(labels?.today ?? say('today'));
    if (!range && one === from) words.push(labels?.chosen ?? say('chosen'));
    if (range && one === from) words.push(labels?.start ?? say('start'));
    if (range && one === to) words.push(labels?.end ?? say('end'));
    if (from && to && one > from && one < to) words.push(labels?.within ?? say('in the range'));
    return words.join(', ');
  };

  /**
   * A page to a closed day goes to the nearest open day of that month, or says that there is none.
   * All other keys are those of the library.
   */
  const page = (event: KeyboardEvent) => {
    setNote('');
    setGoal(undefined);
    const day = (event.target as Element).closest('[data-day]')?.getAttribute('data-day');
    const step = event.key === 'PageUp' ? -1 : event.key === 'PageDown' ? 1 : 0;
    if (!day || !step) return;
    const wanted = (event.shiftKey ? addYears : addMonths)(date(day)!, step);
    // Plain dates sort as text.
    let near = toPlain(wanted);
    for (const one of [min, first]) if (one && near < one) near = one;
    for (const one of [max, last]) if (one && near > one) near = one;
    if (near === toPlain(wanted)) return;
    event.preventDefault();
    event.stopPropagation();
    if (near.slice(0, 7) !== toPlain(wanted).slice(0, 7)) {
      const name = caption(wanted);
      setNote(labels?.noOpenDay?.(name) ?? say('No day can be chosen in {{name}}.', { name }));
      return;
    }
    // Else the library, whose day is no longer shown, chooses one of its own.
    (event.target as HTMLElement).blur();
    setMonth(date(near)!);
    setGoal(near);
  };

  const limits = {
    ...(date(min) && { startMonth: date(min)! }),
    ...(date(max) && { endMonth: date(max)! }),
  };
  const chosen = start && { from: start, to: stop ?? start };
  const pick = (_: unknown, day: Date) => onPick(toPlain(day));
  return (
    <div ref={grid} onKeyDownCapture={page}>
      <DayPicker
        {...limits}
        {...(range
          ? { mode: 'range' as const, selected: chosen, onSelect: pick }
          : { mode: 'single' as const, selected: start, onSelect: pick })}
        dir={dir}
        lang={locale}
        weekStartsOn={weekStartsOn}
        today={date(today) ?? new Date()}
        month={month}
        onMonthChange={setMonth}
        disabled={outside}
        navLayout="around"
        // Six weeks always, so that the panel keeps its height from month to month.
        fixedWeeks
        components={components}
        classNames={range ? classNames : { ...classNames, selected: end }}
        formatters={{
          formatCaption: caption,
          formatWeekdayName: write({ weekday: 'short' }),
          formatDay: (day) => String(day.getDate()),
        }}
        labels={{
          labelGrid: caption,
          labelWeekday: write({ weekday: 'long' }),
          labelDayButton: name,
          labelPrevious: () => labels?.previousMonth ?? say('Previous month'),
          labelNext: () => labels?.nextMonth ?? say('Next month'),
        }}
      />
      <p role="status" className="sr-only">
        {note}
      </p>
    </div>
  );
}
