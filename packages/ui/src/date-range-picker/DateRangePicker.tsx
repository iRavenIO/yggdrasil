import { say } from '../say';
import { useState } from 'react';
import { Button } from '../button/Button';
import { Calendar } from '../calendar/Calendar';
import { DateField } from '../calendar/DateField';
import {
  dateFormat,
  daysIn,
  firstDayOfWeek,
  movePlain,
  limitOf,
  parsePlain,
  problemOf,
  problemWords,
  readDate,
  toPlain,
  writeDate,
  type DateLimit,
  type DateProblem,
  type DateWords,
  type PlainDate,
  type WeekDay,
} from '../calendar/date';
import { mutedText } from '../classes';
import { useControllable } from '../use-controllable';

export interface DateRange {
  from: PlainDate;
  to: PlainDate;
}

export interface DateRangePickerProps {
  value?: DateRange | null;
  defaultValue?: DateRange | null;
  /** Given a whole range, or null when it is cleared. The end is never before the start. */
  onValueChange?: (range: DateRange | null) => void;
  /** A function is asked each time a limit is used. */
  min?: DateLimit;
  max?: DateLimit;
  /** The longest range, in days with both ends. */
  maxDays?: number;
  today?: PlainDate;
  locale?: string;
  weekStartsOn?: WeekDay;
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  labels?: DateWords & {
    start?: string;
    end?: string;
    within?: string;
    pickStart?: string;
    pickEnd?: string;
    endBeforeStart?: string;
    bothDays?: string;
    tooLong?: (days: number) => string;
    days?: (count: number) => string;
  };
}

type End = 'from' | 'to';
const ends: End[] = ['from', 'to'];

interface Wrong {
  problem: DateProblem | 'endBeforeStart' | 'bothDays' | 'tooLong';
  at: End[];
}

export function DateRangePicker({
  value,
  defaultValue = null,
  onValueChange,
  min,
  max,
  maxDays,
  today = toPlain(new Date()),
  locale = navigator.language,
  weekStartsOn,
  defaultOpen = false,
  disabled,
  labels,
  ...rest
}: DateRangePickerProps) {
  const [range, setRange] = useControllable(value, defaultValue, onValueChange);
  const [open, setOpen] = useState(defaultOpen);
  const [start, setStart] = useState<PlainDate>();
  const given = range ? `${range.from} ${range.to}` : '';
  // What is typed in the two fields, until it is taken or another range comes.
  const [typed, setTyped] = useState<{
    given: string;
    from?: string;
    to?: string;
    wrong?: Wrong | undefined;
  }>({
    given,
  });
  let now = typed;
  if (typed.given !== given) {
    now = { given };
    setTyped(now);
  }

  const write = (day: PlainDate | undefined) => {
    const date = parsePlain(day);
    return date ? writeDate(locale, date) : '';
  };
  const whole = parsePlain(range?.from) && parsePlain(range?.to) ? range! : undefined;
  const text = { from: now.from ?? write(range?.from), to: now.to ?? write(range?.to) };
  const reversed: Wrong | undefined =
    whole && whole.to < whole.from ? { problem: 'endBeforeStart', at: ends } : undefined;
  const wrong =
    now.wrong ?? (now.from === undefined && now.to === undefined ? reversed : undefined);

  /** What is typed as a range, or why it is none. */
  const read = (): { range: DateRange | null } | Wrong => {
    const days = { from: '', to: '' };
    for (const end of ends) {
      if (!text[end].trim()) continue;
      const day = now[end] === undefined ? range![end] : readDate(locale, now[end]);
      const problem = problemOf(day, limitOf(min), limitOf(max));
      if (problem) return { problem, at: [end] };
      days[end] = day!;
    }
    if (!days.from && !days.to) return { range: null };
    const empty = ends.filter((end) => !days[end]);
    if (empty.length) return { problem: 'bothDays', at: empty };
    if (days.to < days.from) return { problem: 'endBeforeStart', at: ends };
    if (maxDays && daysIn(days.from, days.to) > maxDays) return { problem: 'tooLong', at: ends };
    return { range: days };
  };
  const take = (next: DateRange | null) => {
    setTyped({ given: next ? `${next.from} ${next.to}` : '' });
    if (next?.from !== range?.from || next?.to !== range?.to) setRange(next);
  };
  const look = (left: boolean) => {
    // A field that is only passed keeps what it was given.
    if (now.from === undefined && now.to === undefined) return true;
    const result = read();
    if ('range' in result) {
      if (left) take(result.range);
      return true;
    }
    // Between the two fields, only a day that is wrong by itself is said.
    const single = result.at.length === 1 && result.problem !== 'bothDays';
    if (left || single) setTyped({ ...now, wrong: result });
    return false;
  };

  const show = (next: boolean) => {
    setOpen(next);
    setStart(undefined);
    if (now.from === undefined && now.to === undefined) return;
    // The panel covers no error: what is typed is taken, or it is said why not. A day that is
    // missing may still be chosen in the calendar.
    const result = read();
    if ('range' in result) take(result.range);
    else if (!next || result.problem !== 'bothDays') setTyped({ ...now, wrong: result });
  };
  const pick = (day: PlainDate) => {
    if (start === undefined) return setStart(day);
    const [from, to] = day < start ? [day, start] : [start, day];
    take({ from, to });
    setOpen(false);
    setStart(undefined);
  };

  const words = (problem: Wrong['problem']) => {
    if (problem === 'endBeforeStart') {
      return labels?.endBeforeStart ?? say('The end is before the start');
    }
    if (problem === 'bothDays') return labels?.bothDays ?? say('Give both days.');
    if (problem === 'tooLong') {
      return (labels?.tooLong ?? ((days) => say('Choose at most {{days}} days.', { days })))(
        maxDays!,
      );
    }
    return problemWords(problem, locale, { min: limitOf(min), max: limitOf(max), today }, labels);
  };
  const count =
    labels?.days ??
    ((days: number) => (days === 1 ? say(say(say('1 day'))) : say('{{days}} days', { days })));
  const said =
    whole && !reversed
      ? `${dateFormat(locale, { dateStyle: 'long' }).formatRange(
          parsePlain(whole.from)!,
          parsePlain(whole.to)!,
        )}, ${count(daysIn(whole.from, whole.to))}`
      : '';
  const example = write(today);
  const reach = start !== undefined && maxDays ? maxDays - 1 : undefined;

  return (
    <DateField
      {...rest}
      disabled={disabled}
      boxes={ends.map((end) => ({
        name: end === 'from' ? (labels?.start ?? say('Start')) : (labels?.end ?? say('End')),
        text: text[end],
        invalid: wrong?.at.includes(end) ?? false,
        onText: (next) => setTyped({ ...now, wrong: undefined, [end]: next }),
      }))}
      calendar={labels?.calendar ?? say('Calendar')}
      example={labels?.example?.(example) ?? say('For example {{example}}', { example })}
      said={said}
      error={wrong && words(wrong.problem)}
      open={open}
      onOpenChange={show}
      onLook={look}
    >
      <p role="status" className={mutedText}>
        {start === undefined ? (
          (labels?.pickStart ?? say('Choose the start'))
        ) : (
          <>
            {/* The date keeps its own order on a page from the right. */}
            <bdi>{write(start)}</bdi>. {labels?.pickEnd ?? say('Choose the end')}
          </>
        )}
      </p>
      <Calendar
        range
        locale={locale}
        weekStartsOn={weekStartsOn ?? firstDayOfWeek(locale)}
        today={today}
        min={limitOf(min)}
        max={limitOf(max)}
        first={reach === undefined ? undefined : movePlain(start!, -reach)}
        last={reach === undefined ? undefined : movePlain(start!, reach)}
        from={start ?? whole?.from}
        to={start === undefined ? whole?.to : undefined}
        onPick={pick}
        labels={labels ?? {}}
      />
      {range && (
        <Button
          variant="quiet"
          onClick={() => {
            take(null);
            setOpen(false);
            setStart(undefined);
          }}
        >
          {labels?.clear ?? say('Clear')}
        </Button>
      )}
    </DateField>
  );
}
