import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useProof } from '../../auth/useProof';
import type { Change } from '../../auth/useProof';
import { api } from '../client';
import type { components, paths } from '../generated/heimdall';

export const jwksKey = ['heimdall', 'jwks', {}] as const;

export function useJwks() {
  return useQuery({
    queryKey: jwksKey,
    queryFn: ({ signal }) =>
      api<components['schemas']['JwkSet']>('GET', '/heimdall/.well-known/jwks.json', { signal }),
  });
}

type Answer<P extends keyof paths> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer A } } } };
}
  ? A
  : never;

export type Member = NonNullable<Answer<'/heimdall/v1/members'>['members']>[number];
export type Invite = NonNullable<Answer<'/heimdall/v1/invites'>['invites']>[number];
export type Key = NonNullable<Answer<'/heimdall/v1/keys'>['keys']>[number];
export type MadeKey =
  paths['/heimdall/v1/keys']['post']['responses']['201']['content']['application/json'];
type KeyBody = paths['/heimdall/v1/keys']['post']['requestBody']['content']['application/json'];
type InviteBody =
  paths['/heimdall/v1/invites']['post']['requestBody']['content']['application/json'];
type Given =
  paths['/heimdall/v1/members/{id}']['put']['requestBody']['content']['application/json'];

export const memberKeys = ['heimdall', 'members'] as const;
export const inviteKeys = ['heimdall', 'invites'] as const;
export const keyKeys = ['heimdall', 'keys'] as const;

const path = (root: string, id: string) => `/heimdall/v1/${root}/${encodeURIComponent(id)}`;

/** A list read page by page with its cursor. */
function useList<A extends { next_cursor?: string | null }>(
  key: readonly unknown[],
  route: string,
  query: Record<string, unknown> = {},
  enabled = true,
) {
  return useInfiniteQuery({
    enabled,
    queryKey: [...key, query],
    queryFn: ({ pageParam, signal }) =>
      api<A>('GET', route, {
        query: { ...query, limit: 200, cursor: pageParam || undefined },
        signal,
      }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
}

/** Asks for the pages that are left, one after the other, while `all` is wanted. */
export function useRest(
  list: {
    hasNextPage: boolean;
    isFetching: boolean;
    isError: boolean;
    fetchNextPage: () => unknown;
  },
  all: boolean,
) {
  const { hasNextPage, isFetching, isError, fetchNextPage } = list;
  useEffect(() => {
    if (all && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [all, hasNextPage, isFetching, isError, fetchNextPage]);
}

export const useMembers = () =>
  useList<Answer<'/heimdall/v1/members'>>(memberKeys, '/heimdall/v1/members');
export const useInvites = () =>
  useList<Answer<'/heimdall/v1/invites'>>(inviteKeys, '/heimdall/v1/invites');
export const useKeys = (owner: 'installation' | 'user', enabled = true) =>
  useList<Answer<'/heimdall/v1/keys'>>(keyKeys, '/heimdall/v1/keys', { owner }, enabled);

// A write whose dialog shows the failure itself.
function useWrite<V>(write: (value: V) => Promise<unknown>, keys: readonly unknown[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    meta: { quiet: true },
    onSettled: () => client.invalidateQueries({ queryKey: keys }),
  });
}

/** Like `useWrite`, for a write that Heimdall may want a proof for. `changes` says in words what is sent. */
function useProvedWrite<V>(write: (value: V) => Promise<unknown>, keys: readonly unknown[]) {
  const prove = useProof();
  return useWrite<{ value: V; changes: Change[] }>(
    ({ value, changes }) => prove(changes, () => write(value)),
    keys,
  );
}

export const usePutMember = () =>
  useProvedWrite<Given & { id: string }>(
    ({ id, ...body }) => api<unknown>('PUT', path('members', id), { body }),
    memberKeys,
  );
export const useTransferOwner = () =>
  useProvedWrite<string>(
    (user) => api<unknown>('POST', '/heimdall/v1/members/transfer-owner', { body: { user } }),
    memberKeys,
  );
export const useInvite = () =>
  useProvedWrite<InviteBody>(
    (body) => api<unknown>('POST', '/heimdall/v1/invites', { body }),
    inviteKeys,
  );
export const useWithdraw = () =>
  useWrite<string>((id) => api<unknown>('DELETE', path('invites', id)), inviteKeys);
export const useRevokeKey = () =>
  useWrite<string>((id) => api<unknown>('DELETE', path('keys', id)), keyKeys);

// Not a mutation: a mutation would keep the answer, and with it the key's secret, in the cache.
export const makeKey = (body: KeyBody) => api<MadeKey>('POST', '/heimdall/v1/keys', { body });
