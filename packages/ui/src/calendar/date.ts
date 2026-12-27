// A plain date is the text yyyy-MM-dd: a day, with no time and no time zone. In memory it is noon
// of that day where the reader is, so that a change of the clocks cannot move it to another day.
import { say } from '../say';
import { addDays, differenceInCalendarDays, format } from 'date-fns';

export type PlainDate = string;
export type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// Below it a year is a typing error, and JavaScript takes the years 0 to 99 for 1900 to 1999.
const firstYear = 1900;

export function parsePlain(text: string | undefined): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text ?? '');
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  if (year < firstYear) return undefined;
  const date = new Date(year, month, day, 12);
  // 30 February is not a date.
  return date.getMonth() === month && date.getDate() === day ? date : undefined;
}

export const toPlain = (date: Date): PlainDate => format(date, 'yyyy-MM-dd');

export const movePlain = (day: PlainDate, days: number): PlainDate =>
  toPlain(addDays(parsePlain(day)!, days));

/** How many days a range has; one day is a range of 1. */
export const daysIn = (from: PlainDate, to: PlainDate) =>
  differenceInCalendarDays(parsePlain(to)!, parsePlain(from)!) + 1;

interface WeekInfo {
  firstDay: number;
}

/** 0 is Sunday. A browser that cannot tell gets Monday, as ISO 8601 has it. */
export function firstDayOfWeek(locale: string): WeekDay {
  const found = new Intl.Locale(locale) as Intl.Locale & {
    weekInfo?: WeekInfo;
    getWeekInfo?: () => WeekInfo;
  };
  const info = found.getWeekInfo?.() ?? found.weekInfo;
  return ((info?.firstDay ?? 1) % 7) as WeekDay;
}

/** Dates in a language, always of the calendar and with the digits that a field can read back. */
export const dateFormat = (locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory', numberingSystem: 'latn' });

export const writeDate = (locale: string, date: Date) =>
  dateFormat(locale, { dateStyle: 'medium' }).format(date);

const plain = (year: string, month: number, day: string): PlainDate | undefined => {
  const text = `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
  return parsePlain(text) && text;
};

/**
 * The day that a person typed: as the language writes it, in figures or with the name of the month,
 * or yyyy-MM-dd. The year has four figures, since a guess of the century could be wrong.
 */
export function readDate(locale: string, typed: string): PlainDate | undefined {
  const clean = (text: string) =>
    text
      .normalize('NFKC')
      // Marks of the direction, which a copied date may hold.
      .replace(/[\u200e\u200f\u061c]/g, '')
      // A dot within a short name, as in Thai.
      .replace(/(?<=\p{L}\p{M}*)\.(?=\p{L})/gu, '')
      .toLocaleLowerCase(locale);
  const text = clean(typed).trim();
  const wordsOf = (from: string) => from.match(/[\p{L}\p{M}]+/gu) ?? [];
  if (!/^[\d\p{L}\p{M}\s.,،/'’-]+$/u.test(text) || text.startsWith('-')) return undefined;
  const numbers = text.match(/\d+/g) ?? [];
  if (numbers.length < 2 || numbers.length > 3) return undefined;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return plain(iso[1]!, Number(iso[2]), iso[3]!);

  const styles: Intl.DateTimeFormatOptions[] = [
    { dateStyle: 'medium' },
    { dateStyle: 'long' },
    { day: 'numeric', month: 'short', year: 'numeric' },
    { month: 'long' },
  ];
  const partsOf = (month: number) =>
    styles.map((style) => dateFormat(locale, style).formatToParts(new Date(2026, month, 1, 12)));
  // Words that only join, as in "22 de dez. de 2026", say nothing.
  const joining = new Set(
    partsOf(0)
      .flat()
      .filter((part) => part.type === 'literal' || part.type === 'era')
      .flatMap((part) => wordsOf(clean(part.value))),
  );
  const words = wordsOf(text).filter((word) => !joining.has(word));

  if (numbers.length === 3) {
    if (words.length > 0) return undefined;
    const order = dateFormat(locale, { year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(new Date(2026, 0, 1, 12))
      .map((part) => part.type)
      .filter((type) => type === 'year' || type === 'month' || type === 'day');
    const of = (type: string) => numbers[order.findIndex((one) => one === type)] ?? '';
    return plain(of('year'), Number(of('month')), of('day'));
  }
  const name = words.join(' ');
  const month = Array.from({ length: 12 }, (_, at) => at).filter((at) =>
    partsOf(at)
      .flat()
      .some((part) => part.type === 'month' && wordsOf(clean(part.value)).join(' ') === name),
  );
  const year = numbers.find((one) => one.length === 4);
  const day = numbers.find((one) => one.length < 3);
  return name && month.length === 1 && year && day ? plain(year, month[0]! + 1, day) : undefined;
}

/** A limit, or how it is worked out: a page may stay open past midnight, and today moves on. */
export type DateLimit = PlainDate | (() => PlainDate);

export const limitOf = (limit: DateLimit | undefined) =>
  typeof limit === 'function' ? limit() : limit;

/** Why a typed day is not taken. */
export type DateProblem = 'noSuchDay' | 'tooEarly' | 'tooLate';

export function problemOf(
  day: PlainDate | undefined,
  min: PlainDate | undefined,
  max: PlainDate | undefined,
): DateProblem | null {
  if (day === undefined) return 'noSuchDay';
  // Plain dates of four-digit years sort as text.
  if (min && day < min) return 'tooEarly';
  return max && day > max ? 'tooLate' : null;
}

export interface DateWords {
  calendar?: string;
  previousMonth?: string;
  nextMonth?: string;
  clear?: string;
  /** What is added to the name of a day in the calendar. */
  today?: string;
  chosen?: string;
  /** How a day may be written. */
  example?: (day: string) => string;
  noSuchDay?: (example: string) => string;
  tooEarly?: (day: string) => string;
  tooLate?: (day: string) => string;
  /** Said when no day of a month is within the limits. */
  noOpenDay?: (month: string) => string;
}

/** The words of a problem; the example is today. */
export function problemWords(
  problem: DateProblem,
  locale: string,
  { min, max, today }: { min?: string | undefined; max?: string | undefined; today: PlainDate },
  labels: DateWords | undefined,
): string {
  const write = (day: string | undefined) => writeDate(locale, parsePlain(day) ?? new Date());
  if (problem === 'tooEarly') {
    return (labels?.tooEarly ?? ((day) => say('The first possible day is {{day}}.', { day })))(
      write(min),
    );
  }
  if (problem === 'tooLate') {
    return (labels?.tooLate ?? ((day) => say('The last possible day is {{day}}.', { day })))(
      write(max),
    );
  }
  return (
    labels?.noSuchDay ??
    ((example) => say('There is no such day. Write it like {{example}}.', { example }))
  )(write(today));
}
