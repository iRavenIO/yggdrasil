// The banners of the whole installation and of a product that is down. A query that is in flight is not
// asked again, and none is asked while the page is hidden. A failure shows nothing.
import { Link, StatusLine } from '@iraven/odin-ui';
import type { StatusItem } from '@iraven/odin-ui';
import { useQuery } from '@tanstack/react-query';
import { useContext, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useLocation } from 'react-router';

import { api } from '../api/client';
import { InstallUnread } from '../api/products';
import { downProducts, watchProducts } from '../api/health';
import { useMember } from '../auth/useMember';
import { productOf } from './nav';
import { alertWords } from './alert-words';
import { isRecord, textOf } from './read';
import { useNameOf } from './useNameOf';

export const POLL_MS = 30_000;

const list = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);

export function useOpenAlerts(refetchInterval: number | false = false) {
  const allowed = useMember().can('odin.alerts.read');
  return useQuery({
    queryKey: ['odin', 'alerts', 'open'],
    queryFn: async ({ signal }) => {
      const query = { state: 'open', limit: 20 };
      const body = await api<unknown>('GET', '/odin/v1/alerts', { query, signal });
      const answer = isRecord(body) ? body : {};
      const alerts = list(answer['alerts']).map((alert) => ({
        key: textOf(alert['key']),
        severity: textOf(alert['severity']),
      }));
      return { alerts, more: Boolean(answer['next_cursor']) };
    },
    enabled: allowed,
    refetchInterval,
  });
}

function useUpgrade() {
  return useQuery({
    queryKey: ['odin', 'install'],
    queryFn: async ({ signal }) => {
      const body = await api<unknown>('GET', '/odin/v1/install', { signal });
      const upgrade = isRecord(body) ? body['upgrade'] : undefined;
      if (!isRecord(upgrade) || !textOf(upgrade['to'])) return null;
      return {
        to: textOf(upgrade['to']),
        finishing: list(upgrade['finishing'])
          .filter((work) => work['state'] !== 'done')
          .map((work) => ({
            product: textOf(work['product']),
            done: Number(work['done']) || 0,
            total: Number(work['total']) || 0,
          })),
      };
    },
    refetchInterval: POLL_MS,
  });
}

export function Banners() {
  const { t, i18n } = useTranslation();
  const upgrade = useUpgrade().data;
  const unread = useContext(InstallUnread);
  const alerts = useOpenAlerts(POLL_MS).data?.alerts ?? [];
  const down = useSyncExternalStore(watchProducts, downProducts);
  const { pathname } = useLocation();
  const product = productOf(pathname);
  const raised = (key: string) => alerts.some((alert) => alert.key === key);
  const critical = alerts.filter(
    (alert) => alert.severity === 'critical' && alert.key !== 'huginn.meter.rebuilding',
  );
  const see = (
    <Link asChild>
      <RouterLink to="/alerts">{t('alerts.see')}</RouterLink>
    </Link>
  );
  const nameOf = useNameOf(critical.map((alert) => alertWords(i18n, alert.key).id));
  const said = (key: string) => {
    const { text, id } = alertWords(i18n, key);
    return id ? `${text} (${nameOf.said(id)})` : text;
  };
  const items: StatusItem[] = [
    // The overview says them itself, with their next steps.
    ...(pathname === '/' ? [] : critical).map((alert) => ({
      id: alert.key,
      tone: 'danger' as const,
      text: t('alerts.critical', { key: said(alert.key) }),
      action: see,
    })),
  ];
  const warn = (id: string, text: string, action?: ReactNode) =>
    items.push({ id, tone: 'warning', text, action });
  if (raised('huginn.meter.rebuilding')) warn('rebuilding', t('alerts.rebuilding'));
  if (raised('saga.evals.budget')) warn('evalsBudget', t('alerts.evalsBudget'), see);
  if (unread) warn('unread', t('alerts.down', { product: t('products.odin') }));
  if (product && down.includes(product) && !(unread && product === 'odin'))
    warn('down', t('alerts.down', { product: t(`products.${product}`) }));
  if (upgrade) {
    const text = [
      t('alerts.upgrade', { version: upgrade.to }),
      ...upgrade.finishing.map((work) => t('alerts.finishing', { ...work })),
    ].join(' ');
    items.push({ id: 'upgrade', tone: 'info', text });
  }
  return (
    <StatusLine
      items={items}
      labels={{
        all: t('alerts.messages'),
        more: (count) => t('alerts.more', { count }),
        tones: {
          danger: t('alerts.danger'),
          warning: t('alerts.warning'),
          info: t('alerts.info'),
        },
      }}
    />
  );
}
