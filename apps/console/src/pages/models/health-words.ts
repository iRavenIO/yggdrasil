import { locale } from '../../locale';
import { useTranslation } from 'react-i18next';

import type { RouteHealth } from '../../api/hooks/huginn';
import { duration } from '../../shell/duration';

/** The breaker of a route in words. */
export function useStateText() {
  const { t } = useTranslation();
  return (row: RouteHealth) => {
    if (row.state !== 'open') return t('page.health.closed');
    if (!row.open_until) return t('page.health.open');
    const until = new Date(row.open_until);
    return until.getTime() <= Date.now()
      ? t('page.health.probe')
      : t('page.health.openUntil', { time: until.toLocaleTimeString(locale()) });
  };
}

/** The numbers of a route; what is not measured is said, never written as 0. */
export function useNumbers() {
  const { t } = useTranslation();
  const none = t('page.health.notMeasured');
  return (row: RouteHealth | undefined) => {
    const ms = (value: number | null | undefined) => (value == null ? none : duration(t, value));
    const ok = row?.ok_10m;
    const fail = row?.fail_10m;
    return {
      calls: ok == null || fail == null ? none : String(ok + fail),
      failures: fail == null ? none : String(fail),
      first: ms(row?.ttfb_ms),
      total: ms(row?.total_ms),
    };
  };
}
