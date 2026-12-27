// The most a first call can cost: every route, its retries, and the names a rule leads to.
import { expect, test } from 'vitest';

import type { Guard, Model, ModelRoute, Name, Price, Provider, Rule } from '../../api/hooks/huginn';
import { bodyOf, plan } from './cost';
import type { Known } from './cost';

const model = (id: string, retries = 0): Model => ({
  id,
  slug: id,
  doors: ['openai_chat'],
  context_tokens: 1000,
  output_tokens: 1000,
  policy: 'priority',
  retries,
  weights_version: 1,
  enabled: true,
  version: 1,
});
const route = (id: string, model_id: string, over: Partial<ModelRoute> = {}): ModelRoute => ({
  id,
  model_id,
  provider_id: `p-${id}`,
  upstream_model: 'up',
  priority: 1,
  weight: 1,
  enabled: true,
  version: 1,
  ...over,
});
const provider = (id: string, base_url = 'https://a.test'): Provider => ({
  id,
  driver: 'openai',
  name: id,
  base_url,
  has_secret: true,
  options: {},
  rpm: null,
  tpm: null,
  budget_credits: null,
  budget_window: null,
  enabled: true,
  version: 1,
});
const price = (id: string, credits: number): Price[] =>
  ['input_token', 'output_token'].map((unit) => ({
    id: `${id}-${unit}`,
    provider_id: id,
    upstream_model: 'up',
    unit,
    credits: unit === 'output_token' ? credits : 0,
    per: 1,
    tier_from: 0,
    valid_from: '2026-01-01T00:00:00Z',
  }));
const name = (id: string, models: string[], over: Partial<Name> = {}): Name => ({
  id,
  name: id,
  policy: 'priority',
  visible_to: 'all',
  cache_enabled: false,
  cache_ttl_seconds: 0,
  cache_scope: 'user',
  weights_version: 1,
  enabled: true,
  version: 1,
  models: models.map((one, at) => ({ model: one, priority: at, weight: 1 })),
  ...over,
});
const rule = (then: Rule['then'], enabled = true): Rule => ({
  id: 'r',
  position: 1,
  title: 'r',
  when: [],
  then,
  enabled,
  version: 1,
});
const guard = (over: Partial<Guard> = {}): Guard => ({
  id: 'g',
  position: 1,
  title: 'g',
  kind: 'model',
  stage: 'input',
  action: 'refuse',
  config: {},
  stream_mode: 'hold',
  names: [],
  on_error: 'refuse',
  enabled: true,
  version: 1,
  ...over,
});

const known = (over: Partial<Known> = {}): Known => ({
  names: [name('small', ['m1', 'm2']), name('large', ['m3'])],
  models: [model('m1'), model('m2', 2), model('m3')],
  routes: [route('a', 'm1'), route('b', 'm2'), route('c', 'm3')],
  providers: [provider('p-a'), provider('p-b'), provider('p-c')],
  prices: [...price('p-a', 1), ...price('p-b', 2), ...price('p-c', 50)],
  rules: [],
  guards: [],
  ...over,
});
const now = Date.parse('2026-12-24T00:00:00Z');
const of = (over: Partial<Known> = {}) => {
  const all = known(over);
  return plan(all.names[0]!, all, now);
};

test('every route counts, each with its retries', () => {
  // m1 once for 100 tokens at 1, m2 three times at 2.
  expect(of()!.most).toBe(100 + 3 * 200);
  expect(of()!.order.map((one) => one.model.id)).toEqual(['m1', 'm2']);
  expect(of()!.sure).toBe(true);
});

const one = (id: string, unit: string, credits: number, over: Partial<Price> = {}): Price => ({
  ...price(id, credits)[0]!,
  id: `${id}-${unit}-${over.tier_from ?? 0}`,
  unit,
  credits,
  ...over,
});
const with_ = (...more: Price[]) => of({ prices: [...known().prices, ...more] })!.most;

test('a fee for each request counts, also for each retry', () => {
  expect(with_(one('p-a', 'request', 7))).toBe(700 + 7);
  expect(with_(one('p-b', 'request', 7))).toBe(700 + 3 * 7);
});

test('the answer may be billed as thinking, at its own price', () => {
  expect(with_(one('p-a', 'reasoning_token', 5))).toBe(5 * 100 + 600);
  expect(with_(one('p-a', 'reasoning_token', 0))).toBe(700);
});

test('what is sent may be billed as read from or written to a cache', () => {
  const sent = JSON.stringify(bodyOf('small', 'max_completion_tokens')).length;
  expect(with_(one('p-a', 'cache_write_token', 3))).toBe(700 + 3 * sent);
  expect(with_(one('p-a', 'cached_input_token', 2))).toBe(700 + 2 * sent);
});

test('a call that is counted shorter may meet a dearer tier; one that it cannot reach does not count', () => {
  const tier = [one('p-a', 'output_token', 0, { tier_from: 10 })];
  expect(with_(...tier)).toBe(700);
  expect(with_(one('p-a', 'output_token', 900, { tier_from: 1000 }))).toBe(700);
});

test('each of the parts that input may be split into is rounded up', () => {
  const third = { per: 3000 };
  expect(with_(one('p-a', 'request', 1, third), one('p-a', 'cache_write_token', 1, third))).toBe(
    700 + 1 + 3,
  );
});

test('a rule may lead to a model by its slug', () => {
  expect(of({ rules: [rule({ use_name: 'm3' })] })!.most).toBe(5000);
});

test('what a split leaves out counts, since a rule may change the policy', () => {
  const split = name('small', ['m1', 'm2'], { policy: 'split' });
  split.models[1]!.weight = 0;
  const all = known({ names: [split] });
  expect(plan(split, all, now)!.most).toBe(700);
  expect(plan(split, all, now)!.order.map((one) => one.model.id)).toEqual(['m1']);
});

test('the first model is not promised where the console cannot know the order', () => {
  const fast = name('small', ['m1', 'm2'], { policy: 'fastest' });
  expect(plan(fast, known({ names: [fast] }), now)!.sure).toBe(false);
});

test('of the names a rule leads to, the dearest counts; a rule that is off does not', () => {
  expect(of({ rules: [rule({ use_name: 'large' })] })!.most).toBe(5000);
  expect(of({ rules: [rule({ use_name: 'large' }, false)] })!.most).toBe(700);
  expect(of({ rules: [rule({ use_name: 'large' })] })!.rule).toBe(true);
});

test('a rule to a name that is not there adds nothing: such a call is refused', () => {
  expect(of({ rules: [rule({ use_name: 'gone' })] })!.most).toBe(700);
});

test('a guard of the name that a rule leads to is said, since that name serves', () => {
  const guards = [guard({ names: ['large'] })];
  expect(of({ rules: [rule({ use_name: 'large' })], guards })!.guard).toBe(true);
  expect(of({ rules: [rule({ use_name: 'large' }, false)], guards })!.guard).toBe(false);
});

test('a guard of a name that holds the model a rule leads to by its slug is said', () => {
  const rules = [rule({ use_name: 'm3' })];
  expect(of({ rules, guards: [guard({ names: ['large'] })] })!.guard).toBe(true);
  expect(of({ rules, guards: [guard({ names: ['m3'] })] })!.guard).toBe(true);
  expect(of({ rules, guards: [guard({ names: ['other'] })] })!.guard).toBe(false);
});

test('a guard that asks a model for this name is said', () => {
  expect(of()!.guard).toBe(false);
  expect(of({ guards: [guard()] })!.guard).toBe(true);
  expect(of({ guards: [guard({ names: ['large'] })] })!.guard).toBe(false);
  expect(of({ guards: [guard({ kind: 'pattern' })] })!.guard).toBe(false);
  expect(of({ guards: [guard({ enabled: false })] })!.guard).toBe(false);
});

test('without a price, or when the amount is too large to be exact, nothing is offered', () => {
  expect(of({ prices: [] })).toBeUndefined();
  expect(of({ prices: price('p-a', Number.MAX_SAFE_INTEGER) })).toBeUndefined();
});

test('the limit has the name that the providers of the name know', () => {
  expect(bodyOf('small', of()!.limit)).toMatchObject({ model: 'small', max_tokens: 100 });
  const own = [provider('p-a', 'https://api.openai.com/v1'), provider('p-b')];
  expect(of({ providers: own })!.limit).toBe('max_completion_tokens');
});
