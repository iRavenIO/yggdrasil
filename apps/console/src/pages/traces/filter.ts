import { locale } from '../../locale';
// The filter of a list of traces, held in the address with the names the service uses. A value that breaks a rule is named and is not sent.
import type { Filter, Query } from '../../api/hooks/saga';
import { addDays, startOf } from '../meter/days';

/** The bounds are those of Saga. */
const TEXT = 256;
const VALUES = 100;
const PAIRS = 16;

export const statuses = ['ok', 'error', 'failed', 'refused'] as const;

export const single = [
  'from',
  'to',
  'user',
  'session',
  'status',
  'kind',
  'min_credits',
  'max_credits',
  'min_ms',
  'max_ms',
] as const;
export const lists = ['name', 'model', 'provider'] as const;
const numbers = ['min_credits', 'max_credits', 'min_ms', 'max_ms'] as const;

export interface Read {
  /** What is sent to the service. */
  query: Query;
  /** The same, as a saved view holds it. */
  filter: Filter;
  /** Names of the address that are not sent. */
  wrong: string[];
}

/** An instant as RFC 3339 writes it. */
export function instant(text: string): number | undefined {
  const form = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,9})?(Z|[+-]\d\d:\d\d)$/;
  if (!form.test(text)) return undefined;
  const at = Date.parse(text);
  const year = new Date(at).getUTCFullYear();
  return year >= 1970 && year < 2200 ? at : undefined;
}

/** @param live The live stream takes neither a time range nor a score. */
export function readFilter(params: URLSearchParams, live = false): Read {
  const query: Query = {};
  const filter: Filter = {};
  const wrong = new Set<string>();
  const tags = new Map<string, string>();
  const scores: string[] = [];
  for (const key of new Set(params.keys())) {
    const all = params.getAll(key);
    const one = all[0]!;
    const once = all.length === 1;
    const list = lists.find((name) => name === key);
    const number = numbers.find((name) => name === key);
    if (live && (key === 'from' || key === 'to' || key.startsWith('score.'))) wrong.add(key);
    else if (list) {
      if (all.length > VALUES || all.some((value) => !value || value.length > TEXT)) wrong.add(key);
      else filter[list] = query[key] = all;
    } else if (key === 'from' || key === 'to') {
      if (!once || instant(one) === undefined) wrong.add(key);
      else filter[key] = query[key] = one;
    } else if (key === 'user' || key === 'session' || key === 'kind') {
      if (!once || !one || one.length > TEXT) wrong.add(key);
      else filter[key] = query[key] = one;
    } else if (key === 'status') {
      const status = statuses.find((name) => name === one);
      if (once && status) filter.status = query[key] = status;
      else wrong.add(key);
    } else if (number) {
      if (!once || !/^\d+$/.test(one) || !Number.isSafeInteger(Number(one))) wrong.add(key);
      else {
        query[key] = one;
        filter[number] = Number(one);
      }
    } else if (key.startsWith('tag.')) {
      const name = key.slice(4);
      if (once && /^[a-z0-9_]{1,32}$/.test(name) && one.length <= TEXT && tags.size < PAIRS) {
        tags.set(name, one);
        query[key] = one;
      } else wrong.add(key);
    } else if (key.startsWith('score.')) scores.push(key);
    // What no filter of a list has: a typing error, or the words of a search.
    else wrong.add(key);
  }
  if (tags.size) filter.tags = Object.fromEntries(tags);
  // A filter holds one score.
  const [key] = scores;
  if (key !== undefined) {
    const { name, op } = scoreParts(key);
    const text = params.get(key)!.trim();
    const value = Number(text);
    if (
      scores.length === 1 &&
      params.getAll(key).length === 1 &&
      name &&
      name.length <= TEXT &&
      (op === 'above' || op === 'below') &&
      text !== '' &&
      Number.isFinite(value)
    ) {
      query[key] = text;
      filter.score = { name, op, value };
    } else for (const one of scores) wrong.add(one);
  }
  const from = filter.from && instant(filter.from);
  const to = filter.to && instant(filter.to);
  if (from !== undefined && to !== undefined && from >= to) {
    wrong.add('from');
    delete query['from'];
    delete filter.from;
  }
  return { query, filter, wrong: [...wrong] };
}

export function scoreParts(key: string) {
  const rest = key.slice('score.'.length);
  const dot = rest.lastIndexOf('.');
  return dot < 0 ? { name: rest, op: '' } : { name: rest.slice(0, dot), op: rest.slice(dot + 1) };
}

/** The address of a saved view. The filter is another person's text: only known fields are read. */
export function writeFilter(saved: unknown): URLSearchParams {
  const out = new URLSearchParams();
  if (typeof saved !== 'object' || saved === null) return out;
  const entries = new Map<string, unknown>(Object.entries(saved));
  const add = (key: string, value: unknown) => {
    if (typeof value === 'string' || typeof value === 'number') out.append(key, String(value));
  };
  for (const key of single) add(key, entries.get(key));
  for (const key of lists) {
    const values = entries.get(key);
    if (Array.isArray(values)) for (const value of values.slice(0, VALUES + 1)) add(key, value);
  }
  const tags = entries.get('tags');
  if (typeof tags === 'object' && tags !== null) {
    for (const [name, value] of Object.entries(tags).slice(0, PAIRS + 1)) add(`tag.${name}`, value);
  }
  const score = entries.get('score');
  if (typeof score === 'object' && score !== null) {
    const parts = new Map<string, unknown>(Object.entries(score));
    add(`score.${String(parts.get('name'))}.${String(parts.get('op'))}`, parts.get('value'));
  }
  return out;
}

const day = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** From the first moment of the first day to the first moment after the last, in this time zone. */
export function instantsOf(days: { from: string; to: string }) {
  return {
    from: startOf(days.from).toISOString(),
    to: startOf(addDays(days.to, 1)).toISOString(),
  };
}

/** The days that two instants of the address cover, for the date picker. */
export function daysOf(from: string | null, to: string | null) {
  const start = instant(from ?? '');
  const end = instant(to ?? '');
  if (start === undefined || end === undefined) return null;
  return { from: day(new Date(start)), to: day(new Date(end - 1)) };
}

/** Two days as this browser writes them, once what they share. */
export function daysText(days: { from: string; to: string }) {
  const at = (text: string) => new Date(`${text}T12:00:00`);
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).formatRange(
    at(days.from),
    at(days.to),
  );
}
