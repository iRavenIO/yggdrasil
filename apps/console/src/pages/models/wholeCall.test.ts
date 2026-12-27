import { describe, expect, test } from 'vitest';

import type { TriedCall } from '../../api/hooks/huginn';
import { conclude, fresh, modelOf, order, size, stepsOf, textOf, withModel } from './wholeCall';

const step = (name: string, result = 'passed') => ({ step: name, result });
/** What the server says of a call, by the types of its tryroute.go and try.go. */
const answer = (more: object = {}): TriedCall =>
  Object.assign<TriedCall, object>(
    {
      version: 7,
      outcome: 'allowed',
      error: null,
      depends_on: [],
      steps: [],
      estimate: { input_tokens: 12, output_tokens: 256, answers: 1 },
      limits: [],
      rules: [],
      rule: null,
      name: { id: 'nam_1', name: 'chat' },
      guards: { input: [], output: [] },
      question_changed: false,
      cache: 'off',
      candidates: [],
      ceilings: [],
    },
    { steps: order.map((name) => step(name)), ...more },
  );
const upTo = (name: string) => [
  ...order.slice(0, order.indexOf(name)).map((one) => step(one)),
  step(name, 'refused'),
];

describe('the conclusion', () => {
  test('is the outcome of the server, and nothing else', () => {
    expect(conclude(answer())).toEqual({ says: 'allowed', at: undefined });
    expect(conclude(answer({ outcome: 'refused', steps: upTo('guards') }))).toEqual({
      says: 'refused',
      at: 'guards',
    });
    expect(conclude(answer({ outcome: 'unknown', steps: upTo('ceilings') }))).toEqual({
      says: 'unknown',
      at: 'ceilings',
    });
  });
  test('of a word that is not known here is "not known"', () => {
    expect(conclude(answer({ outcome: 'delayed' })).says).toBe('newer');
  });
});

describe('the steps', () => {
  const states = (more: object) => stepsOf(answer(more)).map((one) => `${one.step} ${one.state}`);

  test('come in the order of the server', () => {
    expect(stepsOf(answer()).map((one) => one.step)).toEqual([
      'access',
      'read',
      'limits',
      'rules',
      'wishes',
      'name',
      'guards',
      'cache',
      'chain',
      'ceilings',
      'request',
    ]);
    // A newer server may have another order and other steps: they are shown as they came.
    const steps = [step('access'), step('weather', 'windy'), step('read', 'refused')];
    expect(stepsOf(answer({ outcome: 'refused', steps })).slice(0, 4)).toEqual([
      { step: 'access', state: 'passed', result: 'passed' },
      { step: 'weather', state: 'newer', result: 'windy' },
      { step: 'read', state: 'refused', result: 'refused' },
      { step: 'limits', state: 'notRun', why: 'ended', result: '' },
    ]);
  });

  test('after a refusal are not run, and say where the call ended', () => {
    const left = stepsOf(answer({ outcome: 'refused', steps: upTo('rules') })).slice(4);
    expect(left).toHaveLength(7);
    expect(left.every((one) => one.state === 'notRun' && one.why === 'ended')).toBe(true);
  });

  test('a refusal that is not certain is not shown as one', () => {
    const more = { outcome: 'unknown', depends_on: ['cache'], cache: 'possible' };
    expect(states({ ...more, steps: upTo('ceilings') })).toContain('ceilings maybeRefused');
  });

  test('a guard that asks a model takes "passed" away from the guards', () => {
    const input = [{ guard: 'grd_1', action: 'refuse', result: 'not_run', found: [] }];
    const more = { outcome: 'unknown', depends_on: ['model_guard'], guards: { input, output: [] } };
    expect(states(more)).toContain('guards partly');
    // The server names it in depends_on; the list alone is enough too.
    expect(states({ ...more, depends_on: [] })).toContain('guards partly');
  });

  test('the cache is not looked at when it may hold an answer', () => {
    expect(states({ cache: 'possible' })).toContain('cache notLooked');
    expect(states({ cache: 'off' })).toContain('cache passed');
  });

  test('a request that cannot be made, or whose address is not reached, has not passed', () => {
    const steps = order.slice(0, -1).map((name) => step(name));
    const none = stepsOf(answer({ outcome: 'unknown', depends_on: ['provider'], steps })).at(-1);
    expect(none).toEqual({ step: 'request', state: 'notRun', why: 'provider', result: '' });
    expect(states({ outcome: 'unknown', depends_on: ['address'] })).toContain('request partly');
    // Missing with no reason that is known here.
    expect(stepsOf(answer({ steps })).at(-1)).toMatchObject({ state: 'notRun', why: 'unsaid' });
  });
});

describe('what is sent', () => {
  const form = {
    door: 'openai_chat' as const,
    driver: 'gemini',
    path: 'generateContent',
    body: '{"model":"chat","n":12345678901234567890}',
    tags: [],
    kind: 'user' as const,
    user: 'usr_1',
    key: undefined,
  };

  test('the body goes as it was typed, digit for digit', () => {
    expect(textOf(form)).toBe(
      `{"door":"openai_chat","caller":{"kind":"user","user":"usr_1"},"body":${form.body}}`,
    );
  });
  test('driver and path belong to the native door only', () => {
    expect(JSON.parse(textOf({ ...form, door: 'native' }))).toMatchObject({
      driver: 'gemini',
      path: 'generateContent',
    });
  });
  test('tags by name; a key with its own rights; a key only where it belongs', () => {
    const key = { id: 'key_1', scopes: ['huginn.call', 'saga.ingest'] };
    const tags = [{ key: 'team', value: 'blue' }];
    expect(JSON.parse(textOf({ ...form, kind: 'key', user: '', key, tags }))).toMatchObject({
      tags: { team: 'blue' },
      caller: { kind: 'key', key: 'key_1', scopes: ['huginn.call', 'saga.ingest'] },
    });
    // Also those of a user's own key: without them the server takes the usual one.
    const own = { id: 'key_7', scopes: ['muninn.user'] };
    expect(JSON.parse(textOf({ ...form, kind: 'user_key', key: own })).caller).toEqual({
      kind: 'user_key',
      user: 'usr_1',
      key: 'key_7',
      scopes: ['muninn.user'],
    });
    expect(JSON.parse(textOf({ ...form, kind: 'app', key })).caller).toEqual({
      kind: 'app',
      user: 'usr_1',
    });
  });
  test('the size is that of the bytes', () => {
    expect(size('é')).toBe(2);
  });
});

describe('the name in the body', () => {
  test('is read from it and written into it', () => {
    expect(modelOf('{"model":"chat"}')).toBe('chat');
    for (const text of ['', '{', '[]', 'null', '{"model":3}']) expect(modelOf(text)).toBe('');
    expect(JSON.parse(withModel('{"input":"x","model":"a"}', 'b')!)).toEqual({
      input: 'x',
      model: 'b',
    });
    for (const text of ['[1]', '{', '{}', '"model"', '{"input":{"model":"a"}}', '{"a":"model"}']) {
      expect(withModel(text, 'b')).toBeUndefined();
    }
  });
  // What stands before the value, the value, and what stands after it.
  test.each<[string, string, string, string]>([
    ['long numbers', '{"n":12345678901234567890,"e":1e400,"model":', '"a"', ',"m":-0.10}'],
    ['a name that stands there twice', '{"model":"first","x":1,"x":2,"model":', '"a"', ',"x":3}'],
    [
      'text in strings that looks like something else',
      String.raw`{"a":"/* \"model\":\"no\" */ // }{][,: \\","model":`,
      String.raw`"a\"},{\\"`,
      String.raw`,"b":"\"model\":1"}`,
    ],
    ['odd spaces', ' \r\n{\t"model" \n:  ', '"a"', ' \t\r\n , "input"  : [ 1 ,2 ]\n\n}  \n'],
    ['deeper names', '{"o":{"model":"x"},"l":[{"model":"y"}],"model":', '"a"', ',"p":{"model":2}}'],
    ['an escaped name', String.raw`{"mod\u0065l":`, '"a"', '}'],
    ['another value', '{"model":', '{"model":[1,{"x":"}"}]}', ' ,"n":1.0}'],
    ['a number', '{"model": ', '3', '}'],
  ])('only its value changes: %s', (_, before, value, after) => {
    expect(withModel(before + value + after, 'b"c')).toBe(`${before}"b\\"c"${after}`);
    expect(modelOf(withModel(before + value + after, 'b"c')!)).toBe('b"c');
  });
  test('a body of 1 MiB is written into as well', () => {
    const rest = `,"input":"${'\\"é'.repeat(250_000)}"}`;
    expect(withModel(`{"model":"a"${rest}`, 'b') === `{"model":"b"${rest}`).toBe(true);
  });
  test('each door has a body to begin with, which is JSON', () => {
    for (const door of [
      'openai_chat',
      'openai_responses',
      'anthropic_messages',
      'embeddings',
      'native',
    ] as const) {
      expect(modelOf(withModel(fresh(door), 'chat')!)).toBe('chat');
    }
  });
});
