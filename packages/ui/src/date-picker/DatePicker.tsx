import { say } from '../say';
import { useState } from 'react';
import { Button } from '../button/Button';
import { Calendar } from '../calendar/Calendar';
import { DateField } from '../calendar/DateField';
import {
  dateFormat,
  firstDayOfWeek,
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

export interface DatePickerProps {
  /** A plain date, yyyy-MM-dd; empty for none. */
  value?: PlainDate;
  defaultValue?: PlainDate;
  /** Given as it is typed. What is not a possible day is given as none, with the reason. */
  onValueChange?: (date: PlainDate, problem: DateProblem | null) => void;
  /** A function is asked each time a limit is used. */
  min?: DateLimit;
  max?: DateLimit;
  /** The day that is marked as today; the reader's own day when not given. */
  today?: PlainDate;
  locale?: string;
  weekStartsOn?: WeekDay;
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  labels?: DateWords;
}

export function DatePicker({
  value,
  defaultValue = '',
  onValueChange,
  min,
  max,
  today = toPlain(new Date()),
  locale = navigator.language,
  weekStartsOn,
  defaultOpen = false,
  disabled,
  labels,
  ...rest
}: DatePickerProps) {
  const [open, setOpen] = useState(defaultOpen);
  // The text is the member's own while it is typed; without it the field shows the day.
  const [state, setState] = useState<{ day: PlainDate; text?: string }>({
    day: value ?? defaultValue,
  });
  const [left, setLeft] = useState(false);
  let now = state;
  if (value !== undefined && value !== state.day) {
    now = { day: value };
    setState(now);
  }

  const chosen = parsePlain(now.day);
  const check = (text: string) => {
    const day = text.trim() ? readDate(locale, text) : '';
    return { day, problem: day === '' ? null : problemOf(day, limitOf(min), limitOf(max)) };
  };
  const problem = now.text === undefined ? null : check(now.text).problem;

  const type = (text: string) => {
    const read = check(text);
    const day = read.problem ? '' : (read.day ?? '');
    setLeft(false);
    setState({ day, text });
    onValueChange?.(day, read.problem);
  };
  const pick = (day: PlainDate) => {
    setState({ day });
    setOpen(false);
    onValueChange?.(day, null);
  };
  const look = () => {
    setLeft(true);
    if (!problem) setState({ day: now.day });
    return !problem;
  };
  const example = writeDate(locale, parsePlain(today) ?? new Date());

  return (
    <DateField
      {...rest}
      disabled={disabled}
      boxes={[
        {
          text: now.text ?? (chosen ? writeDate(locale, chosen) : ''),
          invalid: left && problem !== null,
          onText: type,
        },
      ]}
      calendar={labels?.calendar ?? say('Calendar')}
      example={labels?.example?.(example) ?? say('For example {{example}}', { example })}
      said={chosen ? dateFormat(locale, { dateStyle: 'full' }).format(chosen) : ''}
      error={
        left && problem
          ? problemWords(problem, locale, { min: limitOf(min), max: limitOf(max), today }, labels)
          : undefined
      }
      open={open}
      onOpenChange={setOpen}
      onLook={look}
    >
      <Calendar
        locale={locale}
        weekStartsOn={weekStartsOn ?? firstDayOfWeek(locale)}
        today={today}
        min={limitOf(min)}
        max={limitOf(max)}
        from={chosen ? now.day : undefined}
        onPick={pick}
        labels={labels ?? {}}
      />
      {chosen && (
        <Button variant="quiet" onClick={() => pick('')}>
          {labels?.clear ?? say('Clear')}
        </Button>
      )}
    </DateField>
  );
}
