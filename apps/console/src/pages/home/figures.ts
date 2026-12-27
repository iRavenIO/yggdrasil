// The figures of the overview, from the usage by hour and status. `calls` are the records of one call
// each; `refused` is every refused call, also those that were gathered into one record.
import { clockHours, hourNames } from '../meter/days';

export interface HourRow {
  hour?: string;
  status?: string;
  calls: number;
  refused?: number;
  credits: number;
}

const HOUR = 3_600_000;
const WEEK = 7 * 24;

/** The `count` hours that end `back` hours before now, the oldest first. */
const window = (now: Date, tz: string, back: number, count: number) => {
  const name = hourNames(tz);
  return Array.from({ length: count }, (_, i) =>
    name(now.getTime() - (back + count - 1 - i) * HOUR),
  );
};

export interface Figures {
  /** Now, and the same hours a week before; nothing where that week has no row. */
  calls: [number, number | undefined];
  cost: [number, number | undefined];
  refused: [number, number | undefined];
  failed: [number, number | undefined];
}

export function figuresOf(rows: HourRow[], tz: string, now: Date, count = 24): Figures {
  const of = (hours: string[]) => {
    const set = new Set(hours);
    return rows.filter((row) => set.has(row.hour ?? ''));
  };
  const present = of(window(now, tz, 0, count));
  const before = of(window(now, tz, WEEK, count));
  const pair = (value: (row: HourRow) => number): [number, number | undefined] => {
    const sum = (list: HourRow[]) => list.reduce((total, row) => total + value(row), 0);
    return [sum(present), before.length ? sum(before) : undefined];
  };
  return {
    calls: pair((row) => row.calls),
    cost: pair((row) => row.credits),
    refused: pair((row) => row.refused ?? 0),
    failed: pair((row) => (row.status === 'error' ? row.calls : 0)),
  };
}

/**
 * One place for each of the last hours, 24 if nothing else is asked, also those without a call. When the clock goes back, one name
 * stands for two hours: usage counts them together, so they are one place, which says so.
 */
export function hoursOf(rows: HourRow[], tz: string, now: Date, count = 24) {
  const names = window(now, tz, 0, count);
  // One hour more, for the one before the window that may have the name of its first.
  const clock = clockHours(tz, now.getTime() - count * HOUR, now.getTime());
  return [...new Set(names)].map((hour) => {
    const here = rows.filter((row) => row.hour === hour);
    const sum = (of: (row: HourRow) => number) => here.reduce((total, row) => total + of(row), 0);
    return {
      hour,
      calls: sum((row) => (row.status === 'refused' ? 0 : row.calls)),
      refused: sum((row) => row.refused ?? 0),
      twice: clock.get(hour)?.twice === true,
    };
  });
}

/** The newest changes that fall into the hours of the chart, at most five; the first has the number 1. */
export function marksOf<T extends { at: string }>(events: T[], tz: string, now: Date, count = 24) {
  const names = new Set(window(now, tz, 0, count));
  const nameHour = hourNames(tz);
  return events
    .map((one) => ({ one, hour: nameHour(Date.parse(one.at)) }))
    .filter(({ hour }) => names.has(hour))
    .slice(0, 5);
}
