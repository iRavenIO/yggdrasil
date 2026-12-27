// What a ceiling needs: how urgent it is, whether a raise holds, and at the present rate when it
// is full. When the pace cannot be known, nothing is said.
import type { Ceiling, Cell } from '../../api/hooks/huginn';

export type Level = 'full' | 'near' | 'rest';

/** Refused calls count as full from the warning mark on, as the alert does. */
export function levelOf(one: Ceiling, cell: Cell | undefined, refused = 0): Level {
  if (!cell || !one.enabled) return 'rest';
  const used = cell.settled + cell.held;
  const mark = (cell.limit_credits * one.warn_percent) / 100;
  if (used >= cell.limit_credits || (refused > 0 && cell.settled >= mark)) return 'full';
  return used >= mark ? 'near' : 'rest';
}

export const raisedNow = (one: Ceiling, now = Date.now()) =>
  one.raised_credits !== null && one.raised_until !== null && Date.parse(one.raised_until) > now;

/** Too little is known before these. */
const PART = 10;
const CALLS = 20;

type Counted = Pick<Cell, 'starts_at' | 'resets_at' | 'settled' | 'held' | 'limit_credits'>;

/** The time it is full at the present rate, if that is before the window begins again. */
export function paceOf(cell: Counted, calls: number, now: number): number | undefined {
  const start = Date.parse(cell.starts_at);
  const end = Date.parse(cell.resets_at);
  const passed = now - start;
  const left = cell.limit_credits - cell.settled - cell.held;
  if (passed * PART < end - start || calls < CALLS || cell.settled <= 0 || left <= 0) return;
  const at = now + (left * passed) / cell.settled;
  return at < end ? Math.round(at) : undefined;
}

/** "18:00" today, else the day with it. */
export function clock(language: string, at: number | string): string {
  const date = new Date(at);
  // A time that cannot be read is not said, and breaks no page.
  if (Number.isNaN(date.getTime())) return '';
  const sameDay = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(!sameDay && { day: 'numeric', month: 'short' }),
  }).format(date);
}
