// The order in which the gateway takes the candidates of a call, as far as the console can know it.
import { describe, expect, test } from 'vitest';

import type { Model, ModelRoute, Name, Price, Provider, RouteHealth } from '../../api/hooks/huginn';
import { choose, routeNumbers } from './choose';
import type { Catalogue, Call, Why } from './choose';

const now = Date.parse('2026-12-01T10:00:00Z');
const provider = (id: string, enabled = true): Provider => ({
  id,
  driver: 'openai',
  name: id,
  base_url: '',
  has_secret: true,
  options: {},
  rpm: null,
  tpm: null,
  budget_credits: null,
  budget_window: null,
  enabled,
  version: 1,
});
const model = (id: string, policy: string, more: Partial<Model> = {}): Model => ({
  id,
  slug: id,
  doors: ['openai_chat'],
  context_tokens: 1000,
  output_tokens: 100,
  policy,
  retries: 1,
  weights_version: 1,
  enabled: true,
  version: 1,
  ...more,
});
const route = (id: string, more: Partial<ModelRoute> = {}): ModelRoute => ({
  id,
  model_id: 'm',
  provider_id: 'p',
  upstream_model: id,
  priority: 1,
  weight: 100,
  enabled: true,
  version: 1,
  ...more,
});
const price = (upstream_model: string, unit: string, credits: number): Price => ({
  id: `${upstream_model}-${unit}`,
  provider_id: 'p',
  upstream_model,
  unit,
  credits,
  per: 1,
  tier_from: 0,
  valid_from: '2026-01-01T00:00:00Z',
});
const priced = (id: string, credits: number) => [
  price(id, 'input_token', credits),
  price(id, 'output_token', credits),
];
const health = (id: string, more: Partial<RouteHealth> = {}): RouteHealth => ({
  route: id,
  model: 'm',
  provider: 'p',
  state: 'closed',
  open_until: null,
  ttfb_ms: 100,
  total_ms: 1000,
  ok_10m: 100,
  fail_10m: 0,
  ...more,
});
const name = (policy: string, models: [string, number, number][] = [['m', 1, 100]]): Name => ({
  id: 'n',
  name: 'chat',
  policy,
  visible_to: 'all',
  cache_enabled: false,
  cache_ttl_seconds: 0,
  cache_scope: 'user',
  weights_version: 1,
  enabled: true,
  version: 1,
  models: models.map(([m, priority, weight]) => ({ model: m, priority, weight })),
});
const call: Call = { door: 'openai_chat', stream: false, input: 10, output: 10 };
const world = (more: Partial<Catalogue>): Catalogue => ({
  models: [model('m', 'priority')],
  routes: [route('a', { priority: 2 }), route('b', { priority: 1 })],
  providers: [provider('p')],
  prices: [...priced('a', 1), ...priced('b', 2)],
  health: [],
  ...more,
});
const order = (catalogue: Catalogue, chain = name('priority'), of = call) =>
  choose(chain, catalogue, of, now).order.map((one) => one.route.id);
const under = (policy: string, more: Partial<Catalogue> = {}, of = call) =>
  order(world({ models: [model('m', policy)], ...more }), name('priority'), of);

describe('the candidates of a call', () => {
  test('priority, then id', () => {
    expect(under('priority')).toEqual(['b', 'a']);
  });
  test('cheapest, by the estimate of this call', () => {
    expect(under('cheapest')).toEqual(['a', 'b']);
  });
  test('fastest: not measured first, then by the time that fits the call', () => {
    const measured = [health('a', { ttfb_ms: 10, total_ms: 900 }), health('b', { total_ms: 500 })];
    expect(under('fastest', { health: measured })).toEqual(['b', 'a']);
    expect(under('fastest', { health: measured }, { ...call, stream: true })).toEqual(['a', 'b']);
    const one = [health('b'), health('a', { total_ms: null })];
    expect(under('fastest', { health: one })).toEqual(['a', 'b']);
  });
  test('stable: share of failures, none under 20 calls', () => {
    const rows = [
      health('a', { ok_10m: 90, fail_10m: 10 }),
      health('b', { ok_10m: 50, fail_10m: 1 }),
    ];
    expect(under('stable', { health: rows })).toEqual(['b', 'a']);
    const few = [health('a'), health('b', { ok_10m: 0, fail_10m: 19 })];
    expect(under('stable', { health: few })).toEqual(['b', 'a']);
  });
  test('split leaves out weight 0 and follows priority after the first', () => {
    const routes = [route('a', { weight: 0 }), route('b', { priority: 3 }), route('c')];
    const catalogue = { routes, prices: [...priced('a', 1), ...priced('b', 1), ...priced('c', 1)] };
    const chosen = choose(
      name('priority'),
      world({ models: [model('m', 'split')], ...catalogue }),
      call,
      now,
    );
    expect(chosen.order.map((one) => one.route.id)).toEqual(['c', 'b']);
    expect(chosen.left).toEqual([{ route: routes[0], why: 'weight' }]);
  });

  test.each<[Why, Partial<Catalogue>]>([
    ['routeOff', { routes: [route('a', { enabled: false })] }],
    ['providerOff', { providers: [provider('p', false)] }],
    ['open', { health: [health('a', { state: 'open', open_until: '2026-12-01T10:01:00Z' })] }],
    ['price', { prices: [price('a', 'input_token', 1)] }],
    ['modelOff', { models: [model('m', 'priority', { enabled: false })] }],
    ['door', { models: [model('m', 'priority', { doors: ['embeddings'] })] }],
  ])('%s leaves a route out', (why, more) => {
    const chosen = choose(name('priority'), world({ routes: [route('a')], ...more }), call, now);
    expect(chosen.order).toEqual([]);
    expect(chosen.left.map((one) => one.why)).toEqual([why]);
  });

  test('a breaker whose time is over is tried again', () => {
    const past = health('b', { state: 'open', open_until: '2026-12-01T09:00:00Z' });
    expect(under('priority', { health: [past] })).toEqual(['b', 'a']);
  });
  test('a fee for each request counts, each part rounded up', () => {
    const third = { per: 3 };
    const prices = [
      { ...price('a', 'input_token', 1), ...third },
      { ...price('a', 'output_token', 1), ...third },
      price('a', 'request', 7),
    ];
    expect(
      choose(name('priority'), world({ routes: [route('a')], prices }), call, now).order[0]!.cost,
    ).toBe(4 + 4 + 7);
  });
  test('a route that prices what the gateway cannot count is left out', () => {
    const prices = [...priced('a', 1), price('a', 'image', 1)];
    const chosen = choose(name('priority'), world({ routes: [route('a')], prices }), call, now);
    expect(chosen.left.map((one) => one.why)).toEqual(['price']);
  });
  test('embeddings need no price of output', () => {
    const catalogue = world({
      models: [model('m', 'priority', { doors: ['embeddings'] })],
      routes: [route('a')],
      prices: [price('a', 'input_token', 1)],
    });
    expect(order(catalogue, name('priority'), { ...call, door: 'embeddings' })).toEqual(['a']);
  });

  test('a model has the value of its first route', () => {
    const catalogue = world({
      models: [model('m', 'priority'), model('n', 'priority')],
      routes: [
        route('a', { priority: 1 }),
        route('b', { priority: 2 }),
        route('c', { model_id: 'n' }),
      ],
      // The first route of m costs 5, though its second costs 1.
      prices: [...priced('a', 5), ...priced('b', 1), ...priced('c', 3)],
    });
    const chain = name('cheapest', [
      ['m', 1, 100],
      ['n', 2, 100],
    ]);
    expect(order(catalogue, chain)).toEqual(['c', 'a', 'b']);
  });

  test('a split name leaves out a model of weight 0', () => {
    const chain = name('split', [['m', 1, 0]]);
    expect(order(world({}), chain)).toEqual([]);
  });

  test('what is not measured is not there, and never 0', () => {
    expect(routeNumbers(undefined)).toEqual({});
    const none = health('a', { ttfb_ms: null, total_ms: null, ok_10m: null, fail_10m: null });
    expect(routeNumbers(none)).toEqual({});
    expect(routeNumbers(health('a', { ok_10m: 0, fail_10m: 0 }))).not.toHaveProperty('failShare');
    expect(routeNumbers(health('a', { ok_10m: 3, fail_10m: 1 }))).toMatchObject({
      failShare: 0.25,
      avgMs: 1000,
      firstByteMs: 100,
    });
  });
});
