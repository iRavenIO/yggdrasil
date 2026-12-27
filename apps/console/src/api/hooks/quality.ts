// The routes of Saga for the quality of answers: scores, review, prompts, datasets, judges and
// experiments. The types are written by hand, for the fields that the pages use.
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, apiBytes } from '../client';
import { traceId } from './saga';
import type { Filter, Score, Tree } from './saga';

export interface ScoreConfig {
  id: string;
  name: string;
  type: 'number' | 'category' | 'boolean';
  min: number | null;
  max: number | null;
  categories: string[];
  description: string;
  /** A score names it, so its type stays. */
  scored: boolean;
  version: number;
}
/** A score with the application that wrote it for its user. An older server does not say it. */
export type AppScore = Score & { app?: string };
export type Value = number | string | boolean;
export interface Given {
  config: string;
  value: Value;
  comment?: string;
}

export interface ReviewQueue {
  id: string;
  name: string;
  configs: string[];
  filter: Filter;
  sample_percent: number;
  enabled: boolean;
  items: { open: number; done: number; skipped: number };
  version: number;
}
export interface ReviewItem {
  id: string;
  queue: string;
  trace: string;
  /** Empty for the whole trace. */
  span: string;
  state: 'open' | 'done' | 'skipped';
  assignee: string | null;
  claimed_until: string | null;
  done_by: string | null;
  done_at: string | null;
}
export interface Taken {
  item: ReviewItem;
  body: Tree;
}

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
export type PromptBody = string | Message[];
export interface PromptVersion {
  version: number;
  body: PromptBody;
  variables: string[];
  config: Record<string, unknown>;
  note: string;
  made_by: string;
  made_at: string;
}
export interface Prompt {
  name: string;
  kind: 'text' | 'chat';
  labels: Record<string, number>;
  /** The number of the newest; 0 while there is none. */
  versions: number;
  created_at: string;
}
export interface PromptPage {
  prompt: Prompt;
  versions: PromptVersion[];
  truncated?: boolean;
}
export interface Average {
  name: string;
  average: number;
  count: number;
}
interface Side {
  version: PromptVersion;
  scores: Average[];
}

export interface Dataset {
  id: string;
  name: string;
  description: string;
  /** Of the items. */
  version: number;
  items: number;
  /** Of the name and the description. */
  edit_version: number;
}
export interface DatasetItem {
  id: string;
  version: number;
  input: unknown;
  expected: unknown;
  meta: Record<string, unknown>;
  from_trace: string;
  from_span: string;
  added_at: string;
}

export interface Judge {
  id: string;
  name: string;
  model_name: string;
  instruction: string;
  config: string;
  filter: Filter;
  sample_percent: number;
  enabled: boolean;
  paused_until: string | null;
  version: number;
}

export interface Experiment {
  id: string;
  name: string;
  dataset: string;
  dataset_version: number;
  target: {
    name?: string;
    model?: string;
    provider?: string;
    prompt?: { name: string; version: number };
  };
  settings: { temperature?: number; max_tokens?: number };
  judges: string[];
  state: 'queued' | 'running' | 'stopped' | 'finished' | 'failed';
  total: number;
  done: number;
  failed: number;
  made_by: string;
  created_at: string;
}
export interface ExperimentRow {
  item: string;
  trace: string;
  /** Absent without the right to read content. */
  output?: string;
  ms: number;
  credits: number;
  error: string;
  scores: { name: string; value: Value }[];
  at: string;
}
export interface Comparison {
  experiments: {
    id: string;
    name: string;
    scores: Average[];
    credits: number;
    ms: number;
    rows: number;
    errors: number;
  }[];
  differ: { item: string; scores: Record<string, { name: string; value: Value }[]> }[];
  truncated?: boolean;
}

const base = '/saga/v1';
/** One part of a path. "." and ".." would name another route. */
function part(id: string): string {
  if (!traceId(id)) throw new TypeError('quality: not an id.');
  return encodeURIComponent(id);
}
export const promptName = (name: string) => /^[a-z0-9][a-z0-9._-]{0,62}$/.test(name);
const promptPath = (name: string) => `${base}/admin/prompts/${part(name)}`;

function useRead<T, R>(
  key: unknown[],
  path: () => string,
  pick: (answer: T) => R,
  enabled = true,
  query?: Record<string, unknown>,
) {
  return useQuery({
    queryKey: ['quality', ...key],
    enabled,
    queryFn: async ({ signal }) => pick(await api<T>('GET', path(), { signal, query })),
  });
}
const whole = <T>(answer: T) => answer;

export const useConfigs = (enabled = true) =>
  useRead(
    ['configs'],
    () => `${base}/score-configs`,
    (answer: { score_configs: ScoreConfig[] }) => answer.score_configs,
    enabled,
  );
export const useQueues = () =>
  useRead(
    ['queues'],
    () => `${base}/review-queues`,
    (answer: { review_queues: ReviewQueue[] }) => answer.review_queues,
  );
export const useQueue = (id: string) =>
  useRead(['queue', id], () => `${base}/review-queues/${part(id)}`, whole<ReviewQueue>);
export const usePrompts = (enabled = true) =>
  useRead(
    ['prompts'],
    () => `${base}/admin/prompts`,
    (answer: { prompts: Prompt[] }) => answer.prompts,
    enabled,
  );
export const usePrompt = (name: string) =>
  useRead(['prompt', name], () => promptPath(name), whole<PromptPage>);
export const useVersions = (name: string, a: number, b: number) =>
  useRead(
    ['compare', name, a, b],
    () => `${promptPath(name)}/compare`,
    whole<{ a: Side; b: Side }>,
    true,
    { a, b },
  );
export const useDatasets = (enabled = true) =>
  useRead(
    ['datasets'],
    () => `${base}/datasets`,
    (answer: { datasets: Dataset[] }) => answer.datasets,
    enabled,
  );
export const useDataset = (id: string) =>
  useRead(['dataset', id], () => `${base}/datasets/${part(id)}`, whole<Dataset>);
export const useJudges = (enabled = true) =>
  useRead(
    ['judges'],
    () => `${base}/judges`,
    whole<{ judges: Judge[]; key_set: boolean }>,
    enabled,
  );
export const useComparison = (ids: string[]) =>
  useRead(
    ['comparison', ids],
    () => `${base}/experiments/compare`,
    whole<Comparison>,
    ids.length >= 2 && ids.length <= 5,
    { ids: ids.join(',') },
  );

const PAGE = 50;
const paged = <T extends { next_cursor: string | null }>(
  path: () => string,
  query: Record<string, unknown> = {},
) => ({
  queryFn: ({ pageParam, signal }: { pageParam: string; signal: AbortSignal }) =>
    api<T>('GET', path(), {
      query: { ...query, limit: PAGE, cursor: pageParam || undefined },
      signal,
    }),
  initialPageParam: '',
  getNextPageParam: (last: T) => last.next_cursor ?? undefined,
});

/** The items are content: they are not kept once they are no longer shown. */
export const useItems = (id: string, version: number | undefined, enabled: boolean) =>
  useInfiniteQuery({
    queryKey: ['quality', 'items', id, version],
    enabled,
    gcTime: 0,
    ...paged<{ items: DatasetItem[]; version: number; next_cursor: string | null }>(
      () => `${base}/datasets/${part(id)}/items`,
      { version },
    ),
  });

const going = (one: Experiment) => one.state === 'queued' || one.state === 'running';
/** An experiment that runs is asked for every 3 seconds, and no longer once it has ended. */
const EVERY = 3000;

export const useExperiments = () =>
  useInfiniteQuery({
    queryKey: ['quality', 'experiments'],
    ...paged<{ experiments: Experiment[]; next_cursor: string | null }>(
      () => `${base}/experiments`,
    ),
    refetchInterval: ({ state }) =>
      state.data?.pages.some((page) => page.experiments.some(going)) ? EVERY : false,
  });
export const useExperiment = (id: string) =>
  useQuery({
    queryKey: ['quality', 'experiment', id],
    queryFn: ({ signal }) => api<Experiment>('GET', `${base}/experiments/${part(id)}`, { signal }),
    refetchInterval: ({ state }) => (state.data && going(state.data) ? EVERY : false),
  });
export const useRows = (id: string, done: number) =>
  useInfiniteQuery({
    // The rows are read again as more of them are done.
    queryKey: ['quality', 'rows', id, done],
    gcTime: 0,
    placeholderData: (before) => before,
    ...paged<{ rows: ExperimentRow[]; next_cursor: string | null }>(
      () => `${base}/experiments/${part(id)}`,
      { rows: 1 },
    ),
  });

export type Kind = 'score-configs' | 'review-queues' | 'datasets' | 'judges' | 'experiments';
export const make = <T = { id: string }>(kind: Kind, body: object) =>
  api<T>('POST', `${base}/${kind}`, { body });
export const change = (kind: Kind, id: string, body: object) =>
  api<unknown>('PATCH', `${base}/${kind}/${part(id)}`, { body });
export const remove = (kind: Kind, id: string) =>
  api<void>('DELETE', `${base}/${kind}/${part(id)}`);

export const giveScore = (trace: string, span: string, given: Given) =>
  api<{ ids: string[] }>('POST', `${base}/scores`, {
    body: { scores: [{ trace, ...(span && { span }), ...given }] },
  });
export const removeScore = (id: string, trace: string) =>
  api<void>('DELETE', `${base}/scores/${part(id)}`, { query: { trace } });

const queue = (id: string) => `${base}/review-queues/${part(id)}`;
/** The next open item with its trace, or nothing when none is open. */
export const takeNext = (id: string, signal?: AbortSignal) =>
  api<Taken | undefined>('POST', `${queue(id)}/next`, { signal });
export const finishItem = (id: string, item: string, scores: Given[]) =>
  api<{ ids: string[] }>('POST', `${queue(id)}/items/${part(item)}/done`, { body: { scores } });
export const skipItem = (id: string, item: string) =>
  api<void>('POST', `${queue(id)}/items/${part(item)}/skip`);
export const addToQueue = (id: string, trace: string, span: string) =>
  api<ReviewItem>('POST', `${queue(id)}/items`, { body: { trace, ...(span && { span }) } });

export const makePrompt = (body: { name: string; kind: Prompt['kind'] }) =>
  api<Prompt>('POST', `${base}/admin/prompts`, { body });
export const makeVersion = (name: string, body: object) =>
  api<PromptVersion>('POST', `${promptPath(name)}/versions`, { body });
export const setLabel = (name: string, label: string, version: number) =>
  api<Prompt>('PUT', `${promptPath(name)}/labels/${part(label)}`, { body: { version } });
export const removeLabel = (name: string, label: string) =>
  api<void>('DELETE', `${promptPath(name)}/labels/${part(label)}`);

const dataset = (id: string) => `${base}/datasets/${part(id)}`;
export const addItems = (id: string, items: object[]) =>
  api<{ ids: string[]; version: number }>('POST', `${dataset(id)}/items`, { body: { items } });
export const removeItem = (id: string, item: string) =>
  api<void>('DELETE', `${dataset(id)}/items/${part(item)}`);
export const addFromTraces = (id: string, filter: Filter, limit: number) =>
  api<{ added: number; version: number }>('POST', `${dataset(id)}/items/from-traces`, {
    body: { filter, limit },
  });
export const exportItems = (id: string, format: 'jsonl' | 'finetune', version: number) =>
  apiBytes(`${dataset(id)}/export`, { query: { format, version } });

export const tryJudge = (id: string, trace: string, span: string) =>
  api<{ name: string; value: Value; reason: string }>('POST', `${base}/judges/${part(id)}/try`, {
    body: { trace, span },
  });
export const steer = (id: string, to: 'stop' | 'continue') =>
  api<Experiment>('POST', `${base}/experiments/${part(id)}/${to}`);

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['quality'] });
}
/** After a score was given or taken back, the traces are read again. */
export function useTraceRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['saga', 'trace'] });
}
