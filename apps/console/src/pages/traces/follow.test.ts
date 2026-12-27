// The reader of the stream and its connecting again, without a page and without waiting.
import { describe, expect, test } from 'vitest';

import { ApiError } from '../../api/client';
import { delay, follow, LONGEST_WAIT, readSpan, skippedCount } from './follow';
import type { LiveSpan, State } from './follow';
import { MAX_EVENT, sseParser } from './sse';

const events = (chunks: string[]) => {
  const out: string[] = [];
  const read = sseParser((event, data) => out.push(`${event}|${data}`));
  chunks.forEach(read);
  return out;
};

describe('the events', () => {
  const text = ': open\r\n\nevent: span\ndata: {"a":1}\n\ndata:two\ndata: lines\r\n\r\n';
  const whole = ['span|{"a":1}', 'message|two\nlines'];

  test('pieces cut anywhere give the same events', () => {
    for (let at = 0; at <= text.length; at += 1) {
      expect(events([text.slice(0, at), text.slice(at)])).toEqual(whole);
    }
    expect(events([...text])).toEqual(whole);
  });

  test('a line that never ends is given up, and the next event is read', () => {
    const read: string[] = [];
    const push = sseParser((event, data) => read.push(`${event}|${data}`));
    push('event: span\ndata: ');
    for (let n = 0; n < 1000; n += 1) push('x'.repeat(1000));
    push('tail\ndata: still the same event\n\n');
    push('data: next\n\n');
    expect(read).toEqual(['message|next']);
  });

  test('a line is not held past the bound, whatever it is', () => {
    let comments = 0;
    const push = sseParser(
      () => {},
      () => (comments += 1),
    );
    push(':');
    for (let n = 0; n < 1000; n += 1) push('x'.repeat(1000));
    push('\n');
    expect(comments).toBe(0);
    push(': ping\n');
    expect(comments).toBe(1);
  });

  test('many short data lines are bounded too', () => {
    const line = `data: ${'y'.repeat(1000)}\n`;
    expect(events([line.repeat(MAX_EVENT / 500), '\n', 'data: z\n\n'])).toEqual(['message|z']);
  });

  test('a span without its ids is no span; other fields may be missing or wrong', () => {
    expect(readSpan('{"trace":"t"}')).toBeUndefined();
    expect(readSpan('not json')).toBeUndefined();
    expect(readSpan('null')).toBeUndefined();
    expect(readSpan('{"trace":"t","span":"s","ms":"9","name":{}}')).toEqual(
      expect.objectContaining({ ms: 0, name: '', credits: 0 }),
    );
    expect(skippedCount('{"count":"x"}')).toBe(0);
    expect(skippedCount('{}')).toBe(0);
  });
});

/** Runs the follower against a list of answers and ends it when they are used up. */
async function run(answers: (Response | ApiError)[]) {
  const waits: number[] = [];
  const states: State[] = [];
  const spans: LiveSpan[] = [];
  const stop = new AbortController();
  await follow({
    open: () => {
      const next = answers.shift();
      if (!next) {
        stop.abort();
        return Promise.reject(new Error('end'));
      }
      return next instanceof Response ? Promise.resolve(next) : Promise.reject(next);
    },
    onSpan: (span) => spans.push(span),
    onSkipped: () => {},
    onState: (state) => states.push(state),
    sleep: (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
    signal: stop.signal,
  });
  return { waits, states, spans, left: answers.length };
}
const gone = (status: number, details?: object) =>
  new ApiError(status, 'code', 'words', '', details);
const empty = () => new Response(': open\n\n');

describe('connecting again', () => {
  test('the waits grow to a bound, and start again once the stream works', async () => {
    const works = new Response(': open\n\nevent: span\ndata: {"trace":"t","span":"s"}\n\n');
    const bytes = () => [empty(), empty(), gone(503), empty()];
    const found = await run([...bytes(), works, empty()]);
    expect(found.waits).toEqual([1000, 2000, 4000, 8000, 1000, 2000]);
    expect(found.spans).toHaveLength(1);
    expect(delay(100)).toBe(LONGEST_WAIT);
  });

  test('waits at least as long as the service asks', async () => {
    const found = await run([gone(429, { retry_after: 10 })]);
    expect(found.waits).toEqual([10_000]);
  });

  test.each([
    [401, 'denied'],
    [403, 'denied'],
    [400, 'refused'],
  ])('stops at %i', async (status, state) => {
    const found = await run([gone(status), empty()]);
    expect(found.states).toEqual(['connecting', state]);
    expect(found.left).toBe(1);
    expect(found.waits).toEqual([]);
  });
});
