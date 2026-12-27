// What the servers say of the three steps. Nothing of it is kept in the browser.
import {
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { api, apiAnswer, ApiError } from '../../api/client';
import type { paths } from '../../api/generated/huginn';
import { useKeys, useRest } from '../../api/hooks/heimdall';
import type { Key } from '../../api/hooks/heimdall';
import { traceId } from '../../api/hooks/saga';
import { useMember } from '../../auth/useMember';
import { addDays, today, zone } from '../meter/days';
import { bodyOf } from './cost';
import type { Plan } from './cost';
import { markSent } from './mark';

const scope = 'huginn.call';

/** The newest key of this member that may call and has not ended. */
export function useOwnKey() {
  const me = useMember();
  const mine = (key: Key) =>
    key.created_by === me.id &&
    !key.revoked_at &&
    (!key.expires_at || Date.parse(key.expires_at) > Date.now()) &&
    key.scopes?.includes(scope) === true;
  const keys = useKeys('installation', me.can('heimdall.keys.read'));
  const found = keys.data?.pages.flatMap((page) => page.keys ?? []).find(mine);
  useRest(keys, !found);
  return {
    key: found,
    /** Every page was read, so a key that is not found is not there. */
    known: found !== undefined || (keys.data !== undefined && !keys.hasNextPage),
    error: keys.error,
    isFetching: keys.isFetching,
    /** Reads the keys anew; whether it is now sure that there is none. */
    none: async () => {
      const { data, isError, error } = await keys.refetch();
      const whole = data !== undefined && !data.pages.at(-1)?.next_cursor;
      if (isError) throw error;
      return whole && !data.pages.some((page) => page.keys?.some(mine));
    },
    refetch: keys.refetch,
  };
}

type Get<P extends keyof paths> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer A } } } };
}
  ? A
  : never;

/** The names this member may use. */
export const useCallable = () =>
  useQuery({
    queryKey: ['huginn', 'callable'],
    queryFn: ({ signal }) =>
      api<Get<'/huginn/v1/models'>>('GET', '/huginn/v1/models', { signal }).then((answer) =>
        answer.data.map((one) => one.id),
      ),
  });

/** The newest answered call of a user or of a key; it is looked for until there is one. */
export const useAnswered = (by: 'user' | 'key', id: string | undefined) =>
  useQuery({
    queryKey: ['huginn', 'calls', 'answered', by, id],
    enabled: id !== undefined,
    queryFn: async ({ signal }) => {
      const tz = zone();
      const to = today(tz);
      const query = { from: addDays(to, -365), to, tz, [by]: id, limit: 50 };
      const { rows } = await api<Get<'/huginn/v1/usage/calls'>>('GET', '/huginn/v1/usage/calls', {
        query,
        signal,
      });
      return rows.find((row) => row.status === 'ok')?.call ?? null;
    },
    refetchInterval: (query) => (query.state.data ? false : 10_000),
  });

/** What the model said, out of an answer whose form the provider chose. */
function textOf(answer: unknown): string {
  const at = (value: unknown, name: string): unknown =>
    typeof value === 'object' && value !== null
      ? Object.entries(value).find(([key]) => key === name)?.[1]
      : undefined;
  const text = at(at(at(at(answer, 'choices'), '0'), 'message'), 'content');
  return typeof text === 'string' ? text : '';
}

const sending = ['huginn', 'first-call'];
interface Said {
  call: string;
  text: string;
}
const isSaid = (data: unknown): data is Said =>
  typeof data === 'object' && data !== null && 'call' in data && 'text' in data;

/**
 * The call itself. It goes on when the page is left, and who comes back finds it: it is kept in the
 * memory of the tab with the name and the answer, which hold no secret.
 */
export function useSend() {
  const client = useQueryClient();
  const { mutate } = useMutation({
    mutationKey: sending,
    meta: { quiet: true },
    mutationFn: async ({ name, limit }: { name: string; limit: Plan['limit'] }): Promise<Said> => {
      markSent();
      const { body, headers } = await apiAnswer<unknown>('POST', '/huginn/v1/chat/completions', {
        body: bodyOf(name, limit),
      });
      return { call: headers.get('odin-call-id') ?? '', text: textOf(body) };
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['huginn', 'calls', 'answered'] }),
  });
  const last = useMutationState({
    filters: { mutationKey: sending },
    select: ({ state }) => ({
      said: isSaid(state.data) ? state.data : undefined,
      error: state.error,
    }),
  }).at(-1);
  const busy = useIsMutating({ mutationKey: sending }) > 0;
  return {
    said: last?.said,
    error: busy ? null : (last?.error ?? null),
    busy,
    send: (name: string, limit: Plan['limit']) => {
      // Asked of the cache, not of what is drawn: that is too late against two presses.
      if (client.isMutating({ mutationKey: sending }) === 0) mutate({ name, limit });
    },
  };
}

const TRIES = 15;

/** Whether the trace of a call is there. It is written a moment after the answer. */
export function useArrived(call: string | undefined) {
  const client = useQueryClient();
  const queryKey = ['saga', 'arrived', call];
  const query = useQuery({
    queryKey,
    enabled: call !== undefined && traceId(call),
    // Only that it is there is kept, nothing of what it holds.
    queryFn: async ({ signal }) => {
      try {
        const path = `/saga/v1/traces/${encodeURIComponent(call ?? '')}`;
        await api<unknown>('GET', path, { query: { span: call }, signal });
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return false;
        throw error;
      }
    },
    refetchInterval: ({ state }) =>
      state.data === false && state.dataUpdateCount < TRIES ? 2000 : false,
  });
  const count = client.getQueryState(queryKey)?.dataUpdateCount ?? 0;
  /** It was asked for so often that it is not looked for any more. */
  return { ...query, tried: count >= TRIES };
}
