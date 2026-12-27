// The first call and the most it can cost, by the gateway's own rules.
import type { Guard, Name, Rule } from '../../api/hooks/huginn';
import { choose, highest } from '../models/choose';
import type { Candidate, Catalogue } from '../models/choose';

export interface Known extends Omit<Catalogue, 'health'> {
  names: Name[];
  rules: Rule[];
  guards: Guard[];
}

export interface Plan {
  /** The routes that would be tried, in order. */
  order: Candidate[];
  /** Whether the first of them is known, but for a rule or a provider that is down. Speed, failures and shares are known to the gateway only. */
  sure: boolean;
  /** In credits, for what is sent and the tokens that are asked for. */
  most: number;
  /** A rule may lead the call to another name; that name is in the amount. */
  rule: boolean;
  /** A guard may ask a model about the call; its cost is not in the amount. */
  guard: boolean;
  limit: 'max_tokens' | 'max_completion_tokens';
}

const door = 'openai_chat';
/** The tokens of answer that are asked for. */
export const output = 100;
const question = 'Say hello in one short sentence.';

export const bodyOf = (name: string, limit: Plan['limit']) => ({
  model: name,
  messages: [{ role: 'user', content: question }],
  [limit]: output,
});

/** What the providers of these routes call the limit of an answer. */
export function limitOf(order: Candidate[], providers: Known['providers']): Plan['limit'] {
  // The newer models of OpenAI take only the second name; services like it know the first.
  return order.some(({ route }) => {
    const url = providers.find((one) => one.id === route.provider_id)?.base_url ?? '';
    return /^https:\/\/api\.openai\.com(\/|$)/.test(url);
  })
    ? 'max_completion_tokens'
    : 'max_tokens';
}

const plain = <T extends { policy: string }>(one: T): T => ({ ...one, policy: 'priority' });

/** Nothing when no route can take the call, or when its cost cannot be bounded. */
export function plan(name: Name, known: Known, now: number): Plan | undefined {
  const all: Catalogue = { ...known, health: [] };
  // A token holds at least one character, so the whole body bounds what is read.
  const longest = JSON.stringify(bodyOf(name.name, 'max_completion_tokens')).length;
  const call = { door, stream: false, input: longest, output };
  const { order } = choose(name, all, call, now);
  const first = order[0];
  if (!first) return undefined;

  // With one plain policy no route is left out for its weight: a rule may change the policy.
  const every: Catalogue = { ...all, models: all.models.map(plain) };
  // A try that was not answered may be billed too, so each counts.
  const sum = (one: Name) =>
    choose(plain(one), every, call, now).order.reduce(
      (total, { route, model }) =>
        total + highest(route, known.prices, call, now) * (1 + model.retries),
      0,
    );
  const targets = known.rules.flatMap(({ enabled, then }) =>
    enabled && then.use_name && then.use_name !== name.name ? [then.use_name] : [],
  );
  // A setting lets the slug of a model stand for a name.
  const slugs = known.models
    .filter((one) => targets.includes(one.slug))
    .map((one) => ({ ...name, id: one.id, models: [{ model: one.id, priority: 0, weight: 1 }] }));
  const led = [
    ...known.names.filter((one) => targets.includes(one.name) || targets.includes(one.id)),
    ...slugs,
  ];
  const most = Math.max(sum(name), ...led.map(sum));
  if (!Number.isSafeInteger(most)) return undefined;

  // The guards are those of the name that serves; for a slug, those of the names that hold its model.
  const holders = known.names.filter(({ models }) =>
    slugs.some((slug) => models.some((one) => one.model === slug.id)),
  );
  const serving = [name, ...led, ...holders].map((one) => one.id);

  const known_ = ['priority', 'cheapest'];
  return {
    order,
    sure:
      order.length === 1 || (known_.includes(name.policy) && known_.includes(first.model.policy)),
    most,
    rule: led.length > 0,
    guard: known.guards.some(
      ({ enabled, kind, names }) =>
        enabled &&
        kind === 'model' &&
        (names.length === 0 || names.some((id) => serving.includes(id))),
    ),
    limit: limitOf(order, known.providers),
  };
}
