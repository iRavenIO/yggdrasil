// The routes of Saga that the pages of traces use. The types are the generated ones.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../client';
import type { components, paths } from '../generated/saga';

type Schema = components['schemas'];
export type Span = Schema['Span'];
export type Score = Schema['Score'];
export type Trace = Schema['Trace'];
export type Tree = Schema['Tree'];

type Answer = paths['/saga/v1/media/{sha256}/ticket']['post']['responses'][200];
type TicketAnswer = Answer['content']['application/json'];

/** An id of a trace that can stand in a path: "." and ".." would name another route. */
export const traceId = (id: string) => /^[A-Za-z0-9._:-]{1,64}$/.test(id) && !/^\.\.?$/.test(id);

function withoutContent(answer: Tree): Tree {
  return {
    ...answer,
    spans: answer.spans.map((span) => {
      const facts = { ...span };
      delete facts.input;
      delete facts.output;
      delete facts.media;
      delete facts.cut;
      return facts;
    }),
    scores: answer.scores.map((score) => {
      const facts = { ...score };
      delete facts.comment;
      return facts;
    }),
  };
}

/**
 * One trace, or one span of it. Without the permission for content nothing of it is kept, so that
 * no part of the page can read it.
 */
export function useTrace(id: string, mayRead: boolean, span?: string) {
  return useQuery({
    queryKey: ['saga', 'trace', { id, mayRead, span }],
    enabled: traceId(id),
    queryFn: async ({ signal }) => {
      const answer = await api<Tree>('GET', `/saga/v1/traces/${encodeURIComponent(id)}`, {
        query: { span },
        signal,
      });
      return mayRead && answer.content ? answer : withoutContent(answer);
    },
  });
}

/** One trace for the page of a session. It is not kept in any cache. Only asked with the permission. */
export async function readTrace(id: string, signal: AbortSignal): Promise<Tree> {
  if (!traceId(id)) throw new TypeError('traces: not an id.');
  const answer = await api<Tree>('GET', `/saga/v1/traces/${encodeURIComponent(id)}`, { signal });
  return answer.content ? answer : withoutContent(answer);
}

/**
 * The address of a file for a picture, sound or film element. It is not kept in any cache, and only
 * the address of this very file is taken.
 */
export async function mediaTicket(reference: string): Promise<{ url: string }> {
  const sha = /^odin-media:\/\/([0-9a-f]{64})\//.exec(reference)?.[1];
  if (!sha) throw new TypeError('media: not a reference.');
  const answer = await api<TicketAnswer>('POST', `/saga/v1/media/${sha}/ticket`);
  if (!new RegExp(`^/saga/v1/media/${sha}\\?t=[A-Za-z0-9._~%=-]+$`).test(answer.url)) {
    throw new TypeError('media: not an address of this file.');
  }
  return { url: answer.url };
}

export type Session = Schema['Session'];
export type View = Schema['View'];
export type Filter = Schema['Filter'];
export type NewView = Schema['NewView'];

/** The filter as a query string has it. */
export type Query = Record<string, string | string[]>;

const PAGE = 50;

function useList<T extends { next_cursor: string | null }>(name: string, query: Query) {
  return useInfiniteQuery({
    queryKey: ['saga', name, query],
    queryFn: ({ pageParam, signal }) =>
      api<T>('GET', `/saga/v1/${name}`, {
        query: { ...query, limit: PAGE, cursor: pageParam || undefined },
        signal,
      }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
}

export const useTraces = (query: Query) => useList<Schema['TraceList']>('traces', query);
export const useTraceCounts = (query: Query) =>
  useQuery({
    queryKey: ['saga', 'trace-counts', query],
    queryFn: ({ signal }) =>
      api<Schema['TraceCounts']>('GET', '/saga/v1/trace-counts', { query, signal }),
  });

/**
 * The traces that hold every word. The words are content: they go in the body, never in an address,
 * and nothing found is kept once it is no longer shown.
 */
export const useFound = (q: string, filter: Filter) =>
  useInfiniteQuery({
    queryKey: ['saga', 'search', { q, filter }],
    queryFn: ({ pageParam, signal }) =>
      api<Schema['FoundList']>('POST', '/saga/v1/search', {
        body: { ...filter, q, limit: PAGE, ...(pageParam && { cursor: pageParam }) },
        signal,
      }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    gcTime: 0,
  });

export const useSessions = (query: Query) => useList<Schema['SessionList']>('sessions', query);

export const useSession = (id: string) =>
  useQuery({
    queryKey: ['saga', 'session', id],
    enabled: traceId(id),
    queryFn: ({ signal }) =>
      api<Schema['SessionPage']>('GET', `/saga/v1/sessions/${encodeURIComponent(id)}`, { signal }),
  });

type ViewList = Schema['ViewList'];

/** All saved views: the pages of the list are asked until the last. */
export const useViews = () =>
  useQuery({
    queryKey: ['saga', 'views'],
    queryFn: async ({ signal }) => {
      const out: View[] = [];
      let cursor = '';
      // A bound, so that a cursor that never ends cannot keep the page asking.
      for (let page = 0; page < 20; page += 1) {
        const answer = await api<ViewList>('GET', '/saga/v1/views', {
          query: { limit: 200, cursor: cursor || undefined },
          signal,
        });
        out.push(...answer.views);
        cursor = answer.next_cursor ?? '';
        if (!cursor) break;
      }
      return out;
    },
  });

export function useViewWrites() {
  const client = useQueryClient();
  const again = () => client.invalidateQueries({ queryKey: ['saga', 'views'] });
  const save = useMutation({
    mutationFn: (body: NewView) => api<View>('POST', '/saga/v1/views', { body }),
    onSuccess: again,
    meta: { quiet: true },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (!traceId(id)) throw new TypeError('views: not an id.');
      await api<void>('DELETE', `/saga/v1/views/${encodeURIComponent(id)}`);
    },
    onSuccess: again,
    meta: { quiet: true },
  });
  return { save, remove };
}
