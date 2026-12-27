// The installer's reads. Its writes go straight to api(): a
// mutation would keep what was sent, secrets included, in the cache of queries.
import { useQuery } from '@tanstack/react-query';

import { api, ApiError } from '../client';
import type { components } from '../generated/odin';

export type Installation = components['schemas']['Installation'];
export type Resource = components['schemas']['Resource'];
export type Setting = components['schemas']['Setting'];
type ResourceList = components['schemas']['ResourceList'];
type SettingList = components['schemas']['SettingList'];

// Not ['odin', 'install']: the banners keep their own reading of the same route there.
export const installationKey = ['odin', 'installation'] as const;

const read = (signal: AbortSignal) => api<Installation>('GET', '/odin/v1/install', { signal });

// Read when a page opens and after a write, never behind the back of a form.
const still = {
  staleTime: Infinity,
  gcTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

/** The first read holds up the console, so it is not waited for longer than this. */
const LIMIT_MS = 3000;
/** How long after a read that failed it is asked again, while no answer has ever come. */
const AGAIN_MS = 5000;

async function readInTime(signal: AbortSignal) {
  const ended = new AbortController();
  const stop = () => ended.abort(signal.reason);
  signal.addEventListener('abort', stop, { once: true });
  const late = setTimeout(
    () => ended.abort(new ApiError(0, 'internal', 'No answer in time.')),
    LIMIT_MS,
  );
  try {
    return await read(ended.signal);
  } finally {
    clearTimeout(late);
    signal.removeEventListener('abort', stop);
  }
}

export function useInstallation() {
  return useQuery({
    queryKey: installationKey,
    queryFn: ({ signal }) => readInTime(signal),
    ...still,
    gcTime: Infinity,
    // Also while the read after a write fails: after "Finish" the installer closes by its answer.
    refetchInterval: ({ state }) =>
      (state.data ? state.isInvalidated && state.error : state.errorUpdateCount > 0)
        ? AGAIN_MS
        : false,
  });
}

/** The same route as the owner, who is also told the steps. */
export function useSteps() {
  return useQuery({
    queryKey: [...installationKey, 'steps'],
    queryFn: ({ signal }) => read(signal),
    ...still,
  });
}

export function useResources() {
  return useQuery({
    queryKey: ['odin', 'resources', {}],
    queryFn: ({ signal }) => api<ResourceList>('GET', '/odin/v1/resources', { signal }),
    ...still,
  });
}

export function useOdinSettings() {
  return useQuery({
    queryKey: ['odin', 'settings', { product: 'odin' }],
    queryFn: ({ signal }) =>
      api<SettingList>('GET', '/odin/v1/settings', { query: { product: 'odin' }, signal }),
    ...still,
  });
}

/** saga.capture, or null while nothing declares it. */
export function useCapture() {
  return useQuery({
    queryKey: ['odin', 'settings', { name: 'saga.capture' }],
    queryFn: async ({ signal }) => {
      try {
        return await api<Setting>('GET', '/odin/v1/settings/saga.capture', { signal });
      } catch (error) {
        if (error instanceof ApiError && error.code === 'setting_unknown') return null;
        throw error;
      }
    },
    ...still,
  });
}
