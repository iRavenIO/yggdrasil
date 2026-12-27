// Users, groups, clients and outside providers of Heimdall. The answers of
// the providers are read from the handlers of the pinned commit (api/SOURCES).
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../client';
import type { components, paths } from '../generated/heimdall';

type Schemas = components['schemas'];
type Answer<P extends keyof paths> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer A } } } };
}
  ? A
  : never;

/** A row of the list: without the ways the account can sign in, which only one user's answer says. */
export type UserListed = Schemas['UserListed'];
export type User = Schemas['User'];
export type Group = Schemas['Group'];
export type Client = Schemas['Client'];
export type Session = Answer<'/heimdall/v1/users/{id}/sessions'>['sessions'][number];
export interface Provider {
  id: string;
  kind: 'google' | 'apple' | 'microsoft' | 'github' | 'oidc';
  name: string;
  issuer: string;
  client_id: string;
  scopes: string;
  allowed_domains: string[];
  join_verified_email: boolean;
  enabled: boolean;
  version: number;
}
export type MadeKey = Answer<'/heimdall/v1/members/{id}/keys'>['keys'][number];

export const userKeys = ['heimdall', 'users'] as const;
export const groupKeys = ['heimdall', 'groups'] as const;
export const clientKeys = ['heimdall', 'clients'] as const;
export const providerKeys = ['heimdall', 'providers'] as const;

export const route = (...parts: string[]) =>
  `/heimdall/v1/${parts.map((part) => encodeURIComponent(part)).join('/')}`;

function useRead<T>(key: readonly unknown[], path: string, enabled = true) {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<T>('GET', path, { signal }),
    enabled,
  });
}

export interface UserFilter {
  q: string;
  status: string;
  group: string;
  role: string;
}

export const useUsers = (filter: UserFilter) =>
  useInfiniteQuery({
    queryKey: [...userKeys, filter],
    queryFn: ({ pageParam, signal }) =>
      api<Answer<'/heimdall/v1/users'>>('GET', route('users'), {
        query: {
          q: filter.q || undefined,
          status: filter.status || undefined,
          group: filter.group || undefined,
          role: filter.role || undefined,
          cursor: pageParam || undefined,
        },
        signal,
      }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

export const useUser = (id: string) => useRead<User>([...userKeys, id], route('users', id));
export const useSessions = (id: string) =>
  useRead<Answer<'/heimdall/v1/users/{id}/sessions'>>(
    [...userKeys, id, 'sessions'],
    route('users', id, 'sessions'),
  );
export const useUserKeys = (id: string) =>
  useRead<Answer<'/heimdall/v1/users/{id}/keys'>>(
    [...userKeys, id, 'keys'],
    route('users', id, 'keys'),
  );
export const useGroups = (enabled = true) =>
  useRead<Answer<'/heimdall/v1/groups'>>(groupKeys, route('groups'), enabled);
/** The attributes of a user that the deployment describes with words. */
export const useDescribed = (enabled = true) =>
  useRead<Answer<'/heimdall/v1/user-attributes'>>(
    ['heimdall', 'user-attributes'],
    route('user-attributes'),
    enabled,
  );
export const useClients = (enabled = true) =>
  useRead<Answer<'/heimdall/v1/clients'>>(clientKeys, route('clients'), enabled);

/** Up to five people whose name or address begins with the text. The answer is not kept. */
export const usePeople = (q: string, enabled: boolean) =>
  useQuery({
    queryKey: [...userKeys, 'found', q],
    queryFn: ({ signal }) =>
      api<Answer<'/heimdall/v1/users'>>('GET', route('users'), { query: { q, limit: 5 }, signal }),
    enabled,
    gcTime: 0,
  });
export const useProviders = (enabled = true) =>
  useRead<{ providers: Provider[] }>(providerKeys, route('providers'), enabled);

/** The installation's keys a person made. Always read anew: the choice is made against what is now. */
export const useMadeKeys = (user: string) =>
  useQuery({
    queryKey: ['heimdall', 'members', user, 'keys'],
    queryFn: ({ signal }) =>
      api<Answer<'/heimdall/v1/members/{id}/keys'>>('GET', route('members', user, 'keys'), {
        signal,
      }),
    staleTime: 0,
    gcTime: 0,
  });

export function useReload(key: readonly unknown[]) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: key });
}
