// The names of other objects, so that a list or a page says who and what, not their ids.
import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { api } from '../api/client';
import { clientKeys, groupKeys, route, userKeys } from '../api/hooks/accounts';
import type { Client, Group, User } from '../api/hooks/accounts';
import { useKeys, useRest } from '../api/hooks/heimdall';
import { useModels, useNames, useProviders, useRoutes } from '../api/hooks/huginn';
import { useMember } from '../auth/useMember';

const id = /^(usr|grp|key|cli|nam|prv|mdl|rte)_[0-9A-Za-z]+$/;
type Kind = 'usr' | 'grp' | 'key' | 'cli' | 'nam' | 'prv' | 'mdl' | 'rte';

export interface NameOf {
  /** The name, or nothing while it is read and when it is not known. */
  name: (value: string) => string | undefined;
  /** The name; else the id, said as an id without a name. Text that is no id stays as it is. */
  said: (value: string) => string;
}

/** Reads only the kinds that are among the ids, and only what the member may read. */
export function useNameOf(ids: readonly (string | null | undefined)[]): NameOf {
  const { t } = useTranslation();
  const me = useMember();
  const asked = [...new Set(ids.filter((one): one is string => !!one && id.test(one)))];
  const of = (kind: Kind) => asked.filter((one) => one.startsWith(`${kind}_`));
  const has = (kind: Kind, permission: string) => of(kind).length > 0 && me.can(permission);

  const users = useQueries({
    queries: of('usr').map((one) => ({
      queryKey: [...userKeys, one],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api<User>('GET', route('users', one), { signal }),
      enabled: me.can('heimdall.users.read'),
    })),
  });
  const groups = useQuery({
    queryKey: groupKeys,
    queryFn: ({ signal }) => api<{ groups: Group[] }>('GET', route('groups'), { signal }),
    enabled: has('grp', 'heimdall.users.read'),
  });
  const clients = useQuery({
    queryKey: clientKeys,
    queryFn: ({ signal }) => api<{ clients: Client[] }>('GET', route('clients'), { signal }),
    enabled: has('cli', 'heimdall.config.read'),
  });
  const own = useKeys('installation', has('key', 'heimdall.keys.read'));
  const theirs = useKeys('user', has('key', 'heimdall.keys.read'));
  useRest(own, has('key', 'heimdall.keys.read'));
  useRest(theirs, has('key', 'heimdall.keys.read'));
  const names = useNames(has('nam', 'huginn.catalog.read'));
  const providers = useProviders(has('prv', 'huginn.catalog.read'));
  const models = useModels(has('mdl', 'huginn.catalog.read'));
  const routes = useRoutes(has('rte', 'huginn.catalog.read'));

  const known = new Map<string, string>();
  const put = (one: string | undefined, name: string | undefined) => {
    if (one && name) known.set(one, name);
  };
  for (const { data } of users) put(data?.id, data?.display_name || data?.email);
  for (const one of groups.data?.groups ?? []) put(one.id, one.name);
  for (const one of clients.data?.clients ?? []) put(one.id, one.name);
  for (const list of [own, theirs])
    for (const page of list.data?.pages ?? [])
      for (const one of page.keys ?? []) put(one.id, one.name);
  for (const one of names.data ?? []) put(one.id, one.name);
  for (const one of providers.data ?? []) put(one.id, one.name);
  for (const one of models.data ?? []) put(one.id, one.slug);
  for (const one of routes.data ?? []) put(one.id, one.upstream_model);

  const reading = [...users, groups, clients, own, theirs, names, providers, models, routes].some(
    (query) => query.fetchStatus === 'fetching',
  );
  return {
    name: (value) => known.get(value),
    said: (value) =>
      known.get(value) ??
      (!id.test(value) || reading ? value : t('common.notNamed', { id: value })),
  };
}
