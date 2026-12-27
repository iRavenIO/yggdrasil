// The candidates of a call in order, by the gateway's own rules, as far as the
// console can know them: an estimate. It does not see the limits of a provider a minute, the room in
// its budget, the rules, or what a split has served.
import type { Model, ModelRoute, Name, Price, Provider, RouteHealth } from '../../api/hooks/huginn';
import { holding } from './Prices';

export interface Catalogue {
  models: Model[];
  routes: ModelRoute[];
  providers: Provider[];
  prices: Price[];
  health: RouteHealth[];
}

export interface Call {
  door: string;
  stream: boolean;
  input: number;
  output: number;
}

export type Why = 'modelOff' | 'door' | 'routeOff' | 'providerOff' | 'weight' | 'open' | 'price';

export interface Candidate {
  model: Model;
  route: ModelRoute;
  /** In credits, for this call. */
  cost: number;
  health: RouteHealth | undefined;
}

export interface Chosen {
  order: Candidate[];
  left: { route: ModelRoute; why: Why }[];
}

/** What the gateway says of a route, without what it has not measured. */
export function routeNumbers(row: RouteHealth | undefined): {
  avgMs?: number;
  firstByteMs?: number;
  failShare?: number;
  state?: 'open';
} {
  if (!row) return {};
  const calls = (row.ok_10m ?? 0) + (row.fail_10m ?? 0);
  return {
    ...(row.total_ms !== null && { avgMs: row.total_ms }),
    ...(row.ttfb_ms !== null && { firstByteMs: row.ttfb_ms }),
    ...(row.fail_10m !== null && calls > 0 && { failShare: row.fail_10m / calls }),
    ...(row.state === 'open' && { state: 'open' as const }),
  };
}

type Size = Pick<Call, 'door' | 'input' | 'output'>;

/** What the gateway cannot count yet: it takes no route that prices one of these. */
const uncounted = ['image', 'audio_second', 'video_second', 'character'];

/** The prices of a route that hold now and that a call of this size can reach. */
function reached(route: ModelRoute, prices: Price[], call: Size, now: number) {
  const mine = prices.filter(
    (p) => p.provider_id === route.provider_id && p.upstream_model === route.upstream_model,
  );
  const held = holding(mine, now);
  return mine.filter((p) => held.get(p.id) === 'now' && p.tier_from <= call.input);
}

/** Rounded up for each unit by itself, as the gateway does. */
const part = (price: Price, amount: number) => Math.ceil((price.credits * amount) / price.per);

/** The price of a call on a route, as the gateway estimates it; nothing when it would not take it. */
export function estimate(
  route: ModelRoute,
  prices: Price[],
  call: Size,
  now: number,
): number | undefined {
  const mine = reached(route, prices, call, now);
  if (mine.some((p) => uncounted.includes(p.unit))) return undefined;
  const of = (unit: string, amount: number) => {
    // The highest tier the call reaches.
    const tier = mine.filter((p) => p.unit === unit).sort((a, b) => b.tier_from - a.tier_from)[0];
    return tier && part(tier, amount);
  };
  const input = of('input_token', call.input);
  // Embeddings answer no tokens.
  const output = call.door === 'embeddings' ? 0 : of('output_token', call.output);
  if (input === undefined || output === undefined) return undefined;
  return input + output + (of('request', 1) ?? 0);
}

/**
 * The most that a call of at most this size can be charged on a route. The provider says how its tokens
 * divide: input may be billed as read from or written to a cache, output as thinking, each at a price of
 * its own, and a shorter count may meet a dearer tier.
 */
export function highest(route: ModelRoute, prices: Price[], call: Size, now: number): number {
  const mine = reached(route, prices, call, now);
  const most = (units: string[], amount: number) => {
    const of = mine.filter((p) => units.includes(p.unit));
    // Each part that the tokens divide into is rounded up.
    const rounded = of.some((p) => p.credits % p.per !== 0) ? units.length - 1 : 0;
    return Math.max(0, ...of.map((p) => part(p, amount))) + rounded;
  };
  return (
    most(['input_token', 'cached_input_token', 'cache_write_token'], call.input) +
    most(['output_token', 'reasoning_token'], call.output) +
    most(['request'], 1)
  );
}

interface Sortable {
  id: string;
  priority: number;
  weight: number;
  first: Candidate;
}

const byPlace = (a: Sortable, b: Sortable) => a.priority - b.priority || a.id.localeCompare(b.id);

const failures = (row: RouteHealth | undefined) => {
  const calls = (row?.ok_10m ?? 0) + (row?.fail_10m ?? 0);
  return calls < 20 ? 0 : (row?.fail_10m ?? 0) / calls;
};

/** The routes of a model, or the models of a name, in the order of a policy. */
function sorted<T extends Sortable>(list: T[], policy: string, stream: boolean): T[] {
  const time = (one: T) => (stream ? one.first.health?.ttfb_ms : one.first.health?.total_ms);
  const key: Record<string, (a: T, b: T) => number> = {
    cheapest: (a, b) => a.first.cost - b.first.cost,
    fastest: (a, b) => {
      const [x, y] = [time(a), time(b)];
      // Not measured is tried first.
      return Number(x != null) - Number(y != null) || (x ?? 0) - (y ?? 0);
    },
    stable: (a, b) => failures(a.first.health) - failures(b.first.health),
  };
  const by = key[policy];
  return [...list].sort((a, b) => by?.(a, b) || byPlace(a, b));
}

/** The routes of one model that could take the call, in the order of its policy. */
function routesOf(
  model: Model,
  catalogue: Catalogue,
  call: Call,
  now: number,
  left: Chosen['left'],
): Candidate[] {
  const takes: Sortable[] = [];
  for (const route of catalogue.routes.filter((r) => r.model_id === model.id)) {
    const health = catalogue.health.find((h) => h.route === route.id);
    const cost = estimate(route, catalogue.prices, call, now);
    const why: Why | undefined = !model.enabled
      ? 'modelOff'
      : !(model.doors ?? []).includes(call.door)
        ? 'door'
        : !route.enabled
          ? 'routeOff'
          : !catalogue.providers.find((p) => p.id === route.provider_id)?.enabled
            ? 'providerOff'
            : model.policy === 'split' && route.weight <= 0
              ? 'weight'
              : health?.state === 'open' && !(Date.parse(health.open_until ?? '') <= now)
                ? 'open'
                : cost === undefined
                  ? 'price'
                  : undefined;
    if (why) left.push({ route, why });
    else
      takes.push({
        id: route.id,
        priority: route.priority,
        weight: route.weight,
        first: { model, route, cost: cost!, health },
      });
  }
  return sorted(takes, model.policy, call.stream).map((one) => one.first);
}

export function choose(name: Name, catalogue: Catalogue, call: Call, now: number): Chosen {
  const left: Chosen['left'] = [];
  const models: (Sortable & { routes: Candidate[] })[] = [];
  for (const entry of name.models) {
    const model = catalogue.models.find((m) => m.id === entry.model);
    if (!model) continue;
    const routes = routesOf(model, catalogue, call, now, left);
    if (name.policy === 'split' && entry.weight <= 0) {
      left.push(...routes.map((one) => ({ route: one.route, why: 'weight' as const })));
      continue;
    }
    const first = routes[0];
    if (first)
      models.push({ id: model.id, priority: entry.priority, weight: entry.weight, first, routes });
  }
  return { order: sorted(models, name.policy, call.stream).flatMap((one) => one.routes), left };
}

/** The route of a model that would be tried first for a plain call: the value of the model. */
export function bestRoute(model: Model, catalogue: Catalogue, now: number): Candidate | undefined {
  const door = (model.doors ?? [])[0] ?? '';
  const plain = { door, stream: false, input: 1000, output: 1000 };
  return routesOf(model, catalogue, plain, now, [])[0];
}
