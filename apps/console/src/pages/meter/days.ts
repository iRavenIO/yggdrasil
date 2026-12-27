// Days as the service takes them: yyyy-MM-dd in the zone of the question. The arithmetic is done on
// the calendar alone, so a day of 23 or 25 hours does not move a date.

export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function today(tz: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((one) => one.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The first moment of a day in the zone of this computer: one o'clock where midnight is left out. */
export const startOf = (day: string) => new Date(`${day}T00:00:00`);

/** The last second of a day in the zone of this computer, as an instant. */
export const lastSecondOf = (day: string) =>
  new Date(startOf(addDays(day, 1)).getTime() - 1000).toISOString();

/** The first day that a range may have: readDay knows no year before 2000. */
export const firstDay = '2000-01-01';

/** A real day written as yyyy-MM-dd, or nothing. */
export function readDay(text: string | null): string | undefined {
  if (!text || !/^2[01]\d\d-\d\d-\d\d$/.test(text)) return undefined;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text : undefined;
}

/** Names an hour as usage names it, in the zone that was asked for: yyyy-MM-ddTHH:00. */
export function hourNames(tz: string): (at: number) => string {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
  });
  return (at) => {
    const part = Object.fromEntries(
      format.formatToParts(at).map(({ type, value }) => [type, value]),
    );
    return `${part['year']}-${part['month']}-${part['day']}T${part['hour']}:00`;
  };
}

const QUARTER = 900_000;

/**
 * The hours from one moment to another as the clock of the zone says them, with whether one name stood
 * for two hours. It goes by quarters, since a zone may be 30 or 45 minutes away from a whole hour.
 */
export function clockHours(tz: string, from: number, to: number): Map<string, { twice: boolean }> {
  const name = hourNames(tz);
  const begun = new Map<string, number>();
  const hours = new Map<string, { twice: boolean }>();
  for (let at = Math.floor(from / QUARTER) * QUARTER; at <= to; at += QUARTER) {
    const hour = name(at);
    const first = begun.get(hour) ?? at;
    begun.set(hour, first);
    hours.set(hour, { twice: at - first >= 4 * QUARTER });
  }
  return hours;
}
