// Follows the live stream: it connects again after an end, with
// growing waits, and stops when the member may no longer read.
import { ApiError } from '../../api/client';
import { sseParser } from './sse';

export interface LiveSpan {
  trace: string;
  span: string;
  kind: string;
  name: string;
  user: string;
  model: string;
  at: string;
  ms: number;
  status: string;
  credits: number;
}

export type State = 'connecting' | 'open' | 'waiting' | 'denied' | 'refused';

export const FIRST_WAIT = 1000;
export const LONGEST_WAIT = 30_000;
export const delay = (attempt: number) =>
  Math.min(LONGEST_WAIT, FIRST_WAIT * 2 ** Math.min(attempt, 10));

const object = (data: string): Map<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(data);
    return typeof value === 'object' && value !== null ? new Map(Object.entries(value)) : undefined;
  } catch {
    return undefined;
  }
};

/** A span of an event. Without its two ids it is no span; any other field may be missing. */
export function readSpan(data: string): LiveSpan | undefined {
  const found = object(data);
  const text = (name: string) => {
    const value = found?.get(name);
    return typeof value === 'string' ? value.slice(0, 256) : '';
  };
  const number = (name: string) => {
    const value = found?.get(name);
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
  };
  if (!text('trace') || !text('span')) return undefined;
  return {
    trace: text('trace'),
    span: text('span'),
    kind: text('kind'),
    name: text('name'),
    user: text('user'),
    model: text('model'),
    at: text('at'),
    ms: number('ms'),
    status: text('status'),
    credits: number('credits'),
  };
}

export function skippedCount(data: string): number {
  const count = object(data)?.get('count');
  return typeof count === 'number' && Number.isSafeInteger(count) && count > 0 ? count : 0;
}

export interface Follow {
  open: (signal: AbortSignal) => Promise<Response>;
  onSpan: (span: LiveSpan) => void;
  onSkipped: (count: number) => void;
  onState: (state: State, error?: ApiError) => void;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  signal: AbortSignal;
}

export const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });

export async function follow({ open, onSpan, onSkipped, onState, sleep, signal }: Follow) {
  let attempt = 0;
  while (!signal.aborted) {
    let least = 0;
    onState('connecting');
    try {
      const response = await open(signal);
      if (signal.aborted) {
        void response.body?.cancel();
        return;
      }
      const reader = response.body?.getReader();
      if (!reader) throw new ApiError(response.status, 'internal', 'No stream.');
      const stop = () => void reader.cancel().catch(() => {});
      signal.addEventListener('abort', stop, { once: true });
      onState('open');
      const decoder = new TextDecoder();
      // The waits start again only when the stream has shown that it works.
      const works = () => (attempt = 0);
      const read = sseParser((event, data) => {
        if (signal.aborted) return;
        if (event === 'span') {
          const span = readSpan(data);
          if (span) onSpan(span);
        } else if (event === 'skipped') onSkipped(skippedCount(data));
        works();
      }, works);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          // The first line of a stream says only that it is open.
          read(text.replace(/^: open\n\n/, ''));
        }
      } finally {
        signal.removeEventListener('abort', stop);
        stop();
      }
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ApiError) {
        if ([401, 403].includes(error.status) || error.code === 'invalid_grant') {
          return onState('denied', error);
        }
        if (error.status === 400) return onState('refused', error);
        const after = object(JSON.stringify(error.details ?? {}))?.get('retry_after');
        if (typeof after === 'number') least = Math.min(after * 1000, LONGEST_WAIT);
      }
    }
    if (signal.aborted) return;
    onState('waiting');
    await sleep(Math.max(least, delay(attempt)), signal);
    attempt += 1;
  }
}
