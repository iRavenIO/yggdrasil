// The routes of Huginn: the catalogue, usage, ceilings and limits. The types are the generated ones.
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../client';
import type { components, paths } from '../generated/huginn';

type Route = keyof paths;
const root = '/huginn/v1/admin/' satisfies string;

type Schema = components['schemas'];
export type Provider = Schema['Provider'];
export type Driver = Schema['Driver'];
export type Model = Schema['Model'];
export type ModelRoute = Schema['Route'];
export type Price = Schema['Price'];
export type Name = Omit<Schema['Name'], 'visible_to'> & { visible_to: 'all' | string[] };
export type Ceiling = Schema['Ceiling'];
export type Rule = Schema['Rule'];
export type Guard = Schema['Guard'];
export type RouteHealth = Answer<'/huginn/v1/admin/health'>['routes'][number];
export type Limit = Schema['Limit'];
export type Cell = Schema['Cell'];
export type UsageRow = Schema['UsageRow'];
export type UsageTotals = Schema['UsageTotals'];
export type UsageCall = Schema['UsageCall'];

// Only the fields of a provider are kept, so a secret that was answered never reaches the cache.
const provider = (v: Provider): Provider => ({
  id: v.id,
  driver: v.driver,
  name: v.name,
  base_url: v.base_url,
  has_secret: v.has_secret,
  options: v.options,
  rpm: v.rpm,
  tpm: v.tpm,
  budget_credits: v.budget_credits,
  budget_window: v.budget_window,
  enabled: v.enabled,
  version: v.version,
});

// The description leaves visible_to open: it is "all", or the ids of groups. It is narrowed here.
const named = (v: Schema['Name']): Name => ({
  ...v,
  visible_to: Array.isArray(v.visible_to)
    ? v.visible_to.filter((one) => typeof one === 'string')
    : 'all',
});

const same = <T>(value: T) => value;

type List = 'drivers' | 'providers' | 'models' | 'routes' | 'prices' | 'names' | 'rules' | 'guards';

/** A whole list: the routes that page are asked until the last page. */
function useAll<R, T>(list: List, read: (one: R) => T, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['huginn', list, {}],
    queryFn: async ({ signal }) => {
      const out: T[] = [];
      let cursor = '';
      do {
        const answer = await api<Partial<Record<List, R[]>> & { next_cursor?: string | null }>(
          'GET',
          `${root}${list}` satisfies string,
          { query: { limit: 200, cursor: cursor || undefined }, signal },
        );
        out.push(...(answer[list] ?? []).map(read));
        cursor = answer.next_cursor ?? '';
      } while (cursor);
      return out;
    },
  });
}

export const useDrivers = () => useAll('drivers', same<Driver>);
export const useProviders = (enabled = true) => useAll('providers', provider, enabled);
export const useModels = (enabled = true) => useAll('models', same<Model>, enabled);
export const useRoutes = (enabled = true) => useAll('routes', same<ModelRoute>, enabled);
export const usePrices = () => useAll('prices', same<Price>);
export const useNames = (enabled = true) => useAll('names', named, enabled);
export const useRules = (enabled = true) => useAll('rules', same<Rule>, enabled);
export const useGuards = (enabled = true) => useAll('guards', same<Guard>, enabled);

type Kind = 'providers' | 'models' | 'routes' | 'prices' | 'names' | 'rules' | 'guards';
const one = (kind: Kind, id: string) => `${root}${kind}/${encodeURIComponent(id)}`;

// The writes are calls, not mutations: a mutation keeps what was sent in a cache, and the body of a
// provider holds its secret.
export const create = (kind: Kind, body: object) =>
  api<{ id: string }>('POST', `${root}${kind}`, { body }).then((answer) => answer.id);
// The row as the service has it after a change carries its new version.
export const change = (kind: Kind, id: string, body: object) =>
  api<{ version?: number }>('PATCH', one(kind, id), { body });
// The row as the service has it after a change, with its new version.
export const changeRoute = (id: string, body: object) =>
  api<ModelRoute>('PATCH', one('routes', id), { body });
export const changeModel = (id: string, body: object) =>
  api<Model>('PATCH', one('models', id), { body });
export const remove = (kind: Kind, id: string) =>
  api<unknown>('DELETE', one(kind, id)).then(() => undefined);
export const addKnown = (providerId: string, models: string[]) =>
  api<unknown>('POST', `${one('providers', providerId)}/models`, { body: { models } }).then(
    () => undefined,
  );

/** What the gateway copies share of each route now. */
export const useHealth = () =>
  useQuery({
    queryKey: ['huginn', 'health', {}],
    queryFn: ({ signal }) =>
      api<Answer<'/huginn/v1/admin/health'>>('GET', '/huginn/v1/admin/health', { signal }).then(
        (answer) => answer.routes,
      ),
    // Not asked while the page is hidden: the client stops an interval then.
    refetchInterval: 5000,
  });

/** One small real call to a provider. */
export const testProvider = (id: string, upstream: string) =>
  api<Posted<'/huginn/v1/admin/providers/{id}/test'>>('POST', `${one('providers', id)}/test`, {
    body: upstream ? { upstream_model: upstream } : {},
  });

export const order = (kind: 'rules' | 'guards', ids: string[]) =>
  api<unknown>('POST', `${root}${kind}/order`, { body: { ids } });

type Body<P extends keyof paths> = paths[P] extends {
  post: { requestBody: { content: { 'application/json': infer B } } };
}
  ? B
  : never;
export type RuleCall = Body<'/huginn/v1/admin/rules/try'>;

// Tries are calls too: what was typed for one is kept in no cache.
export const tryRules = (body: RuleCall) =>
  api<Posted<'/huginn/v1/admin/rules/try'>>('POST', '/huginn/v1/admin/rules/try', { body });
/** A pattern guard answers what it finds; a model guard its verdict and what the try cost. */
export const tryGuard = (id: string, text: string) =>
  api<Posted<'/huginn/v1/admin/guards/{id}/try'>>('POST', `${one('guards', id)}/try`, {
    body: { text },
  });

export type PastCalls = Schema['PastCalls'];
type Past = Omit<
  Body<'/huginn/v1/admin/guards/try-past'> & Body<'/huginn/v1/admin/rules/try-past'>,
  'guard' | 'rule'
>;
/** What a draft would have done with past calls. Its patterns can be secret, and it is kept nowhere. */
export const tryPast = (
  what: 'guard' | 'rule',
  body: Past & { guard?: object; rule?: object },
  signal: AbortSignal,
) => api<PastCalls>('POST', `${root}${what}s/try-past`, { body, signal });

export type TriedCall = Schema['TriedCall'];
/** What would happen to a whole call. The body of it may be somebody's question, and it is kept nowhere. */
export const tryCall = (text: string, signal: AbortSignal) =>
  api<TriedCall>('POST', '/huginn/v1/admin/calls/try' satisfies Route, {
    raw: { text, type: 'application/json' },
    signal,
  });

/** Who filled a ceiling in its present window. A default has no spending of its own. */
export const useSpending = (id: string, enabled: boolean) =>
  useQuery({
    enabled,
    queryKey: ['huginn', 'spending', id],
    queryFn: ({ signal }) =>
      api<Answer<'/huginn/v1/ceilings/{id}/spending'>>('GET', `${meter('ceilings', id)}/spending`, {
        signal,
      }),
  });

export const raiseCeiling = (
  id: string,
  body: { version: number; raised_credits: number; raised_until: string },
) => api<Ceiling>('POST', `${meter('ceilings', id)}/raise`, { body });
export const endRaise = (id: string) => api<Ceiling>('DELETE', `${meter('ceilings', id)}/raise`);

/** After a write every list of Huginn is asked again: one write can change several. */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['huginn'] });
}

type Posted<P extends keyof paths> = paths[P] extends {
  post: { responses: { 200: { content: { 'application/json': infer A } } } };
}
  ? A
  : never;

/** A question of usage, as the service takes it: days of the zone tz. */
export interface UsageQuery {
  from: string;
  to: string;
  tz: string;
  group_by?: string | undefined;
  user?: string | undefined;
  group?: string | undefined;
  key?: string | undefined;
  name?: string | undefined;
  model?: string | undefined;
  provider?: string | undefined;
}

type Answer<P extends keyof paths> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer A } } } };
}
  ? A
  : never;

export const useUsage = (query: UsageQuery, enabled = true) =>
  useQuery({
    enabled,
    queryKey: ['huginn', 'usage', query],
    queryFn: ({ signal }) =>
      api<Answer<'/huginn/v1/usage'>>('GET', '/huginn/v1/usage', { query: { ...query }, signal }),
  });

export const useCalls = (query: Omit<UsageQuery, 'group_by'>) =>
  useInfiniteQuery({
    queryKey: ['huginn', 'calls', query],
    queryFn: ({ pageParam, signal }) =>
      api<Answer<'/huginn/v1/usage/calls'>>('GET', '/huginn/v1/usage/calls', {
        query: { ...query, limit: 100, cursor: pageParam || undefined },
        signal,
      }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

export const useCeilings = (enabled = true) =>
  useQuery({
    enabled,
    queryKey: ['huginn', 'ceilings', {}],
    queryFn: ({ signal }) =>
      api<Answer<'/huginn/v1/ceilings'>>('GET', '/huginn/v1/ceilings', { signal }).then(
        (answer) => answer.ceilings,
      ),
  });

export const useLimits = () =>
  useQuery({
    queryKey: ['huginn', 'limits', {}],
    queryFn: ({ signal }) =>
      api<Answer<'/huginn/v1/limits'>>('GET', '/huginn/v1/limits', { signal }).then(
        (answer) => answer.limits,
      ),
  });

/** The amounts, asked only when wanted: a member who may not see them asks for nothing. */
export const useCeilingState = (wanted: boolean) =>
  useQuery({
    queryKey: ['huginn', 'ceiling-state', {}],
    queryFn: ({ signal }) =>
      api<Answer<'/huginn/v1/ceilings/state'>>('GET', '/huginn/v1/ceilings/state', { signal }),
    enabled: wanted,
  });

type Meter = 'ceilings' | 'limits';
const meter = (kind: Meter, id?: string) =>
  `/huginn/v1/${kind}${id === undefined ? '' : `/${encodeURIComponent(id)}`}`;
export const createMeter = (kind: Meter, body: object) =>
  api<unknown>('POST', meter(kind), { body });
export const changeMeter = (kind: Meter, id: string, body: object) =>
  api<{ version?: number }>('PATCH', meter(kind, id), { body });
export const removeMeter = (kind: Meter, id: string) =>
  api<unknown>('DELETE', meter(kind, id)).then(() => undefined);

/** The routes this file calls; a route that the description loses no longer compiles. */
export const called: Route[] = [
  '/huginn/v1/ceilings/{id}/spending',
  '/huginn/v1/ceilings/{id}/raise',
  '/huginn/v1/admin/drivers',
  '/huginn/v1/admin/providers',
  '/huginn/v1/admin/providers/{id}',
  '/huginn/v1/admin/providers/{id}/models',
  '/huginn/v1/admin/models',
  '/huginn/v1/admin/models/{id}',
  '/huginn/v1/admin/routes',
  '/huginn/v1/admin/routes/{id}',
  '/huginn/v1/admin/prices',
  '/huginn/v1/admin/prices/{id}',
  '/huginn/v1/admin/names',
  '/huginn/v1/admin/names/{id}',
  '/huginn/v1/usage',
  '/huginn/v1/usage/calls',
  '/huginn/v1/ceilings',
  '/huginn/v1/ceilings/{id}',
  '/huginn/v1/ceilings/state',
  '/huginn/v1/limits',
  '/huginn/v1/limits/{id}',
];
