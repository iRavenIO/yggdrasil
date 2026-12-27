// The templates of spaces and their versions, as the handlers of the
// commit in api/SOURCES answer them.
import { useQuery } from '@tanstack/react-query';

import { api } from '../client';
import type { components, paths } from '../generated/muninn';

export type Template = components['schemas']['Template'];
export type State = 'draft' | 'waiting' | 'active' | 'past';
export type StepName = 'folder' | 'note' | 'table' | 'sql' | 'collection' | 'move';

export interface Step {
  step: StepName;
  path?: string;
  text?: string;
  statements?: string[];
  unless?: string;
  embed?: boolean;
  dimension?: number | undefined;
  distance?: 'cosine' | 'dot' | 'l2' | undefined;
  from?: string;
  to?: string;
}

export interface Version {
  version: number;
  state: State;
  made_by: string;
  made_at: string;
  activated_at: string | null;
  spaces_done: number;
  spaces_failed: number;
  /** Names the stored steps and `corrects`; a change and a publishing send the one they read. */
  revision?: string;
  corrects?: number;
  steps?: Step[];
}

export interface Change {
  op: string;
  path: string;
  from?: string;
}

export interface Failed {
  user: string;
  reason: string;
}

export type SpacePage =
  paths['/muninn/v1/admin/spaces']['get']['responses']['200']['content']['application/json'];

const base = '/muninn/v1/admin/templates';
export const templateKeys = ['muninn', 'templates'] as const;
export const templateRoute = (...parts: (string | number)[]) =>
  [base, ...parts.map((part) => encodeURIComponent(part))].join('/');

export const useTemplates = () =>
  useQuery({
    queryKey: [...templateKeys, 'list'],
    queryFn: ({ signal }) =>
      api<components['schemas']['TemplateList']>('GET', base, { signal }).then(
        (one) => one.templates,
      ),
  });

/** How often a version that is on its way is read again. */
export const POLL = 5000;

/** The versions of a template, the newest first; read again while one is on its way. */
export const useVersionList = (id: string) =>
  useQuery({
    queryKey: [...templateKeys, id, 'versions'],
    queryFn: ({ signal }) =>
      api<{ versions: Version[] }>('GET', templateRoute(id, 'versions'), { signal }).then((one) =>
        [...one.versions].sort((a, b) => b.version - a.version),
      ),
    refetchInterval: ({ state }) =>
      state.data?.some((one) => one.state === 'waiting') ? POLL : false,
  });

/** Beyond this many pages the spaces are said to be more, not counted. */
const PAGES = 50;

/** How many spaces there are of a kind: what a new version can reach. */
export const useSpaceCount = (kind: 'user' | 'shared' | undefined) =>
  useQuery({
    enabled: kind !== undefined,
    queryKey: ['muninn', 'spaces', 'count', kind],
    queryFn: async ({ signal }) => {
      if (kind === 'shared') {
        const { spaces } = await api<components['schemas']['SharedSpaceList']>(
          'GET',
          '/muninn/v1/admin/shared',
          { signal },
        );
        return { count: spaces.length, more: false };
      }
      let count = 0;
      let cursor: string | null = null;
      for (let page = 0; page < PAGES; page++) {
        const answer: SpacePage = await api<SpacePage>('GET', '/muninn/v1/admin/spaces', {
          query: { limit: 200, cursor: cursor ?? undefined },
          signal,
        });
        count += answer.spaces.length;
        cursor = answer.next_cursor;
        if (!cursor) return { count, more: false };
      }
      return { count, more: true };
    },
  });

export const useFailed = (id: string, version: number, cursor: string) =>
  useQuery({
    queryKey: [...templateKeys, id, 'failed', version, cursor],
    queryFn: ({ signal }) =>
      api<{ failed: Failed[]; cursor?: string }>(
        'GET',
        templateRoute(id, 'versions', version, 'failed'),
        { query: { cursor: cursor || undefined }, signal },
      ),
  });
