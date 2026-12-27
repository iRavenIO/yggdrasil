import { describe, expect, test } from 'vitest';

import type { Span } from '../../api/hooks/saga';
import { pathOfCall, pathOfList } from './path';
import { sentenceOf } from './sentence';

const call = (over: Partial<Span> = {}) =>
  ({
    span: 'a',
    parent: '',
    kind: 'call',
    source: 'huginn',
    name: 'support-reply',
    status: 'ok',
    code: '',
    rule: '',
    cached: false,
    tries: [],
    guards: [],
    ms: 900,
    ...over,
  }) as Span;

const stage = (id: string) => ({ grd_in: 'input', grd_out: 'output' })[id] as 'input' | undefined;
const states = (span: Span) => pathOfCall(span, stage)!.stations.map((one) => one.state);
const failed = (code: string, over: Partial<Span> = {}) => call({ status: 'error', code, ...over });

describe('the path of a call: rule, guard, ceiling, model, guard', () => {
  test.each<[string, Span, string]>([
    ['nothing set', call(), 'idle idle passed passed idle'],
    ['a rule applied', call({ rule: 'rul_1' }), 'changed idle passed passed idle'],
    [
      'a mask on the question and a flag on the answer',
      call({
        guards: [
          { guard: 'grd_in', action: 'mask' },
          { guard: 'grd_out', action: 'flag' },
        ],
      }),
      'idle changed passed passed passed',
    ],
    [
      'a model guard that allowed',
      call({ guards: [{ guard: 'grd_in', action: 'refuse', verdict: 'allow' }] }),
      'idle passed passed passed idle',
    ],
    ['a second try', call({ tries: [{}, {}] }), 'idle idle passed retried idle'],
    ['from the cache', call({ cached: true }), 'idle idle idle idle idle'],
    ['the ceiling is full', failed('ceiling_reached'), 'idle idle stopped idle idle'],
    ['a rule refused', failed('rule_refused'), 'stopped idle idle idle idle'],
    [
      'the answer refused by a guard',
      failed('guard_refused', { guards: [{ guard: 'grd_out', action: 'refuse' }] }),
      'idle idle passed passed stopped',
    ],
    ['every provider failed', failed('upstream_error'), 'idle idle passed stopped idle'],
    ['the caller left', failed('caller_gone'), 'idle idle passed passed idle'],
  ])('%s', (_, span, expected) => {
    expect(states(span).join(' ')).toBe(expected);
  });

  test('a station after the one that stopped was never come to', () => {
    const reached = (span: Span) => pathOfCall(span, stage)!.stations.map((one) => one.reached);
    expect(reached(failed('ceiling_reached'))).toEqual([true, true, true, false, false]);
    expect(reached(call())).toEqual([true, true, true, true, true]);
  });

  test('a guard whose side is not known is counted, not placed', () => {
    const path = pathOfCall(call({ guards: [{ guard: 'gone', action: 'mask' }] }), stage)!;
    expect(path.unplaced).toBe(1);
    expect(path.stations.map((one) => one.state)).not.toContain('changed');
  });

  test.each([
    ['a tool', call({ kind: 'tool' })],
    ['a call that did not pass the gateway', call({ source: 'sdk' })],
  ])('%s has no path', (_, span) => {
    expect(pathOfCall(span, stage)).toBeUndefined();
  });
});

describe('the path from what the trace store says', () => {
  test('the side of a find is the one of the call, also of a guard that is gone', () => {
    const span = call({ guards: [{ guard: 'gone', action: 'mask', stage: 'output' }] });
    expect(states(span).join(' ')).toBe('idle idle passed passed changed');
    expect(pathOfCall(span, stage)!.unplaced).toBe(0);
  });

  test('a row of a list has the same path, and none for a call outside the gateway', () => {
    const row = {
      source: 'huginn',
      code: 'guard_refused',
      rule: '',
      cached: false,
      tries: 0,
      guards: [{ stage: 'input', action: 'refuse', verdict: '' }],
      held_credits: 0,
      stands_for: 1,
    };
    expect(pathOfList(row)!.stations.map((one) => one.state)).toEqual([
      'idle',
      'stopped',
      'idle',
      'idle',
      'idle',
    ]);
    expect(pathOfList({ ...row, source: 'sdk' })).toBeUndefined();
  });
});

describe('the sentence on a trace', () => {
  const of = (spans: Span[], ms = 900) => sentenceOf(spans, ms);
  const tool = (over: Partial<Span>) => call({ span: 'b', parent: 'a', kind: 'tool', ...over });

  test('all is well: nothing is said', () => {
    expect(of([call()])).toBeUndefined();
  });

  test('refused, by any step', () => {
    expect(of([call(), failed('ceiling_reached', { span: 'b', parent: 'a' })])).toEqual({
      rule: 'refused',
      name: 'support-reply',
      code: 'ceiling_reached',
    });
  });

  test('failed, when the first step failed', () => {
    expect(of([failed('upstream_error')])?.rule).toBe('failed');
  });

  test('a step failed and the whole ended well', () => {
    expect(of([call(), tool({ status: 'error', name: 'search' })])).toEqual({
      rule: 'stepFailed',
      name: 'search',
      code: '',
    });
  });

  test('a second try, with the time the first ones took', () => {
    expect(of([call({ tries: [{ ms: 1200 }, { ms: 500 }] })])).toEqual({
      rule: 'retried',
      name: 'support-reply',
      tries: 2,
      ms: 1200,
    });
  });

  test('where the time went: only for ten seconds and more, and half of it in one step', () => {
    const slow = tool({ name: 'search', ms: 8000 });
    expect(of([call({ ms: 12000 }), slow], 12000)).toEqual({
      rule: 'long',
      name: 'search',
      ms: 8000,
      of: 12000,
    });
    expect(of([call({ ms: 9999 }), slow], 9999)).toBeUndefined();
    expect(of([call({ ms: 20000 }), slow], 20000)).toBeUndefined();
  });
});
