import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useProof } from '../../auth/useProof';
import type { Change } from '../../auth/useProof';
import { api } from '../client';
import type { components } from '../generated/odin';

type Setting = components['schemas']['Setting'];
type SettingList = components['schemas']['SettingList'];
type SettingWrite = components['schemas']['SettingWrite'];

const settings = '/odin/v1/settings';
const one = (name: string) => `${settings}/${encodeURIComponent(name)}`;

export const settingKeys = {
  all: ['odin', 'settings'] as const,
  list: (product?: string) => ['odin', 'settings', { product }] as const,
  one: (name: string) => ['odin', 'settings', { name }] as const,
};

export function useSettings(product?: string) {
  return useQuery({
    queryKey: settingKeys.list(product),
    queryFn: ({ signal }) => api<SettingList>('GET', settings, { query: { product }, signal }),
  });
}

export function useSetting(name: string) {
  return useQuery({
    queryKey: settingKeys.one(name),
    queryFn: ({ signal }) => api<Setting>('GET', one(name), { signal }),
  });
}

export function usePutSetting() {
  const client = useQueryClient();
  const prove = useProof();
  return useMutation({
    /** `changes` says in words what is sent, for a person who is asked for a proof first. */
    mutationFn: ({
      name,
      changes = [],
      ...body
    }: SettingWrite & { name: string; changes?: Change[] }) =>
      prove(changes, () => api<Setting>('PUT', one(name), { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: settingKeys.all }),
  });
}

export function useDeleteSetting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ name, if_version }: { name: string; if_version: number }) =>
      api<unknown>('DELETE', one(name), { query: { if_version } }),
    onSuccess: () => client.invalidateQueries({ queryKey: settingKeys.all }),
  });
}
