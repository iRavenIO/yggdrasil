// The cost over time as a chart draws it: one place for each day or hour that was asked for.
import type { ChartPoint, Series } from '@iraven/odin-ui';

import { exact } from './amounts';
import { addDays, clockHours, today } from './days';

export const filterKeys = ['user', 'group', 'key', 'name', 'model', 'provider'] as const;
export const groupable = ['day', 'hour', ...filterKeys, 'door', 'status'] as const;
export type Group = (typeof groupable)[number];
type Row = { credits: number } & { [group in Group]?: string };

const DAY = 24 * 3_600_000;
/** More hours than these cannot be told apart in a chart. */
const HOURLY_DAYS = 31;

export interface Range {
  from: string;
  to: string;
  tz: string;
  now: Date;
}

/** Every day from the first to the last, but none that has not come. */
function daysOf({ from, to, tz, now }: Range): string[] {
  const end = [to, today(tz, now)].sort()[0]!;
  const days: string[] = [];
  for (let day = from; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/** The hours of those days as the clock of the zone says them: 23 when it goes forward. */
function hoursOf({ from, to, tz, now }: Range) {
  // No zone is a whole day away from UTC.
  const end = Math.min(Date.parse(to) + 2 * DAY, now.getTime());
  return [...clockHours(tz, Date.parse(from) - DAY, end)].filter(
    ([hour]) => hour.slice(0, 10) >= from && hour.slice(0, 10) <= to,
  );
}

/** The credits of the rows, one series for each value of the first grouping that is not time. */
export function courseOf(
  rows: readonly Row[],
  groups: readonly Group[],
  range: Range,
  names: { whole: string; none: string; twice: (hour: string) => string },
): { unit: 'day' | 'hour'; series: Series[]; data: ChartPoint[] } | 'no time' | 'too large' {
  const hourly = groups.includes('hour');
  if (!hourly && !groups.includes('day')) return 'no time';
  const long = Date.parse(range.to) - Date.parse(range.from) >= HOURLY_DAYS * DAY;
  const unit = hourly && !long ? 'hour' : 'day';
  const by = groups.find((one) => one !== 'day' && one !== 'hour');

  const keys = new Map<string, string>();
  const places = new Map<string, Record<string, number>>();
  const doubled = new Set<string>();
  if (unit === 'day') for (const day of daysOf(range)) places.set(day, {});
  else {
    for (const [hour, { twice }] of hoursOf(range)) {
      places.set(hour, {});
      if (twice) doubled.add(hour);
    }
  }
  for (const row of rows) {
    const value = by ? row[by] || names.none : names.whole;
    // The keys are ours: a value from the server is never the name of a property.
    const key = keys.get(value) ?? `s${keys.size}`;
    keys.set(value, key);
    const label = (hourly ? row.hour?.slice(0, unit === 'day' ? 10 : undefined) : row.day) ?? '';
    const values = places.get(label) ?? {};
    const sum = (values[key] ?? 0) + row.credits;
    if (!exact(row.credits) || !exact(sum)) return 'too large';
    values[key] = sum;
    places.set(label, values);
  }
  // No row is no spending, which is known: 0, and not a gap.
  const zeros = Object.fromEntries([...keys.values()].map((key) => [key, 0]));
  return {
    unit,
    series: [...keys].map(([name, key]) => ({ key, name })),
    data: [...places]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([place, values]) => ({
        label: doubled.has(place) ? names.twice(place) : place,
        values: { ...zeros, ...values },
      })),
  };
}
