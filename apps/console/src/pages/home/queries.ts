// What the overview reads. Each is renewed every 30 seconds, and not while the page is hidden.
import { useQuery } from '@tanstack/react-query';

import { api } from '../../api/client';
import type { components as Huginn } from '../../api/generated/huginn';
import type { components as Odin } from '../../api/generated/odin';
import { addDays, today, zone } from '../meter/days';

const every = { refetchInterval: 30_000 };

export const useAttention = () =>
  useQuery({
    queryKey: ['odin', 'alerts', 'overview'],
    queryFn: ({ signal }) =>
      api<Odin['schemas']['AlertPage']>('GET', '/odin/v1/alerts', {
        query: { state: 'open', limit: 100 },
        signal,
      }),
    ...every,
  });

/** By hour and status, from eight days ago: the last 24 hours and the same a week before. */
export const useHours = (enabled: boolean) =>
  useQuery({
    enabled,
    queryKey: ['huginn', 'usage', 'overview'],
    queryFn: ({ signal }) => {
      const tz = zone();
      const to = today(tz);
      return api<{ rows: Huginn['schemas']['UsageRow'][] }>('GET', '/huginn/v1/usage', {
        query: { from: addDays(to, -8), to, tz, group_by: 'hour,status' },
        signal,
      });
    },
    ...every,
  });

export const useFullest = (enabled: boolean) =>
  useQuery({
    enabled,
    queryKey: ['huginn', 'ceilings', 'overview'],
    queryFn: async ({ signal }) => {
      const [{ ceilings }, { cells }] = await Promise.all([
        api<{ ceilings: Huginn['schemas']['Ceiling'][] }>('GET', '/huginn/v1/ceilings', { signal }),
        api<{ cells: Huginn['schemas']['Cell'][] }>('GET', '/huginn/v1/ceilings/state', { signal }),
      ]);
      const used = (cell: Huginn['schemas']['Cell']) => cell.settled + cell.held;
      return cells
        .flatMap((cell) => {
          const ceiling = ceilings.find((one) => one.id === cell.ceiling);
          if (!ceiling || cell.limit_credits <= 0) return [];
          return [{ ceiling, cell, used: used(cell), limit: cell.limit_credits }];
        })
        .sort((a, b) => b.used / b.limit - a.used / a.limit)
        .slice(0, 3);
    },
    ...every,
  });

const change = /\.(created|updated|deleted|changed)$/;

export const useChanges = (enabled: boolean) =>
  useQuery({
    queryKey: ['odin', 'events', 'overview'],
    queryFn: ({ signal }) =>
      api<Odin['schemas']['EventPage']>('GET', '/odin/v1/events', {
        query: { limit: 50 },
        signal,
      }).then((page) => page.events.filter((one) => change.test(one.type))),
    enabled,
    ...every,
  });
