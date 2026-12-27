// The people and objects that the command menu finds. The lists come from the routes of their pages,
// which check the permission; they are read once somebody types and searched here. Only people are
// asked for on the server, since there may be many thousands.
import { useEffect, useState } from 'react';

import { useClients, useGroups, usePeople } from '../api/hooks/accounts';
import { useKeys, useRest } from '../api/hooks/heimdall';
import { useGuards, useModels, useNames, useProviders, useRules } from '../api/hooks/huginn';
import { useMember } from '../auth/useMember';
import { isId, isPerson, isSecret, opens } from './nav';

export type Kind =
  'name' | 'model' | 'provider' | 'guard' | 'rule' | 'key' | 'group' | 'client' | 'person';

export interface Thing {
  id: string;
  kind: Kind;
  label: string;
  /** Beside the label in place of the kind: what tells two people of one name apart. */
  detail?: string;
  to: string;
}

const MOST = 20;
/** After the last key, before people are asked for. */
const REST_MS = 250;

/** The things whose name holds the text, the first twenty, and how many there are. */
export function hits(all: Thing[], text: string): { shown: Thing[]; count: number } {
  const typed = text.trim().toLocaleLowerCase();
  const found = typed ? all.filter((one) => one.label.toLocaleLowerCase().includes(typed)) : [];
  return { shown: found.slice(0, MOST), count: found.length };
}

/** The text once no key was pressed for a moment. */
export function useRested(text: string) {
  const [rested, setRested] = useState(text);
  useEffect(() => {
    const later = setTimeout(() => setRested(text), REST_MS);
    return () => clearTimeout(later);
  }, [text]);
  return rested;
}

export function useThings(query: string) {
  const { can, isOn } = useMember();
  const typed = query.trim();
  const rested = useRested(typed);
  const wanted = typed !== '' && !isSecret(typed) && !isId(typed);
  const may = (path: string) => wanted && opens(`${path}/:id`, can, isOn);

  const names = useNames(may('/names'));
  const models = useModels(may('/models'));
  const providers = useProviders(may('/providers'));
  const guards = useGuards(may('/guards'));
  const rules = useRules(may('/rules'));
  const groups = useGroups(may('/groups'));
  const clients = useClients(may('/clients'));
  const keys = useKeys('installation', may('/keys'));
  useRest(keys, may('/keys'));
  const asksPeople = may('/users') && typed.length >= 2 && isPerson(typed);
  const settled = rested === typed;
  const people = usePeople(typed, asksPeople && settled);

  const of = (kind: Kind, root: string, id: string, label: string, detail?: string): Thing => ({
    id,
    kind,
    label,
    to: `${root}/${encodeURIComponent(id)}`,
    ...(detail && { detail }),
  });
  const things = [
    ...(names.data ?? []).map((one) => of('name', '/names', one.id, one.name)),
    ...(models.data ?? []).map((one) => of('model', '/models', one.id, one.slug)),
    ...(providers.data ?? []).map((one) => of('provider', '/providers', one.id, one.name)),
    ...(guards.data ?? []).map((one) => of('guard', '/guards', one.id, one.title)),
    ...(rules.data ?? []).map((one) => of('rule', '/rules', one.id, one.title)),
    ...(keys.data?.pages ?? [])
      .flatMap((page) => page.keys ?? [])
      .filter((one) => !one.revoked_at)
      .map((one) => of('key', '/keys', one.id ?? '', one.name ?? '')),
    ...(groups.data?.groups ?? []).map((one) => of('group', '/groups', one.id, one.name)),
    ...(clients.data?.clients ?? []).map((one) => of('client', '/clients', one.id, one.name)),
  ];
  const lists = [names, models, providers, guards, rules, groups, clients, keys, people];
  const more = keys.hasNextPage && !keys.isError;
  return {
    objects: hits(wanted ? things : [], typed),
    // The server chose them: they stand also where the name does not hold the text.
    people: asksPeople
      ? (people.data?.users ?? []).map((one) =>
          of('person', '/users', one.id, one.display_name || one.email, one.email),
        )
      : [],
    waiting: wanted && (lists.some((one) => one.isLoading) || more || (asksPeople && !settled)),
    /** People are not asked for: it has not the form of a name or an address. */
    unasked: may('/users') && !isPerson(typed),
    failed: wanted && lists.some((one) => one.isError),
  };
}
