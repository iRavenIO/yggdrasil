import { DataTable, FilterBar, PageHeader, useUrlFilters } from '@iraven/odin-ui';
import type { ColumnDef, FilterDef, Sort } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useSearchParams } from 'react-router';

import { useHealth, useModels, useProviders, useRoutes } from '../../api/hooks/huginn';
import type { RouteHealth } from '../../api/hooks/huginn';
import { PageState } from '../../shell/states';
import { Failure } from '../access/common';
import { useNumbers, useStateText } from './health-words';

export default function Health({ title }: { title: string }) {
  const { t } = useTranslation();
  const health = useHealth();
  const models = useModels();
  const providers = useProviders();
  const routes = useRoutes();
  const state = useStateText();
  const numbers = useNumbers();
  const [params, setParams] = useSearchParams();

  const model = (id: string) => models.data?.find((m) => m.id === id)?.slug ?? id;
  const provider = (id: string) => providers.data?.find((p) => p.id === id)?.name ?? id;
  const upstream = (id: string) => routes.data?.find((r) => r.id === id)?.upstream_model ?? id;

  const options = (ids: string[], name: (id: string) => string) =>
    [...new Set(ids)].map((value) => ({ value, label: name(value) }));
  const rows = health.data ?? [];
  const defs: FilterDef[] = [
    {
      key: 'state',
      label: t('page.catalogue.state'),
      kind: 'select',
      options: ['closed', 'open'].map((value) => ({
        value,
        label: t(`page.health.state_${value}`),
      })),
    },
    {
      key: 'model',
      label: t('page.health.model'),
      kind: 'select',
      options: options(
        rows.map((r) => r.model),
        model,
      ),
    },
    {
      key: 'provider',
      label: t('page.health.provider'),
      kind: 'select',
      options: options(
        rows.map((r) => r.provider),
        provider,
      ),
    },
  ];
  const [filter, setFilter] = useUrlFilters<Record<string, string | undefined>>(defs);

  /** A column: what it shows, and what it is sorted by; what is not measured goes last. */
  const column = (
    id: string,
    shown: (row: RouteHealth) => React.ReactNode,
    by: (row: RouteHealth) => string | number | null,
  ) => ({ id, header: t(`page.health.${id}`), cell: shown, by });
  const columns = [
    column(
      'route',
      (row) => <span className="wrap-anywhere">{upstream(row.route)}</span>,
      (row) => upstream(row.route),
    ),
    column(
      'model',
      (row) => (
        <RouterLink className="underline wrap-anywhere" to={`/models/${row.model}`}>
          {model(row.model)}
        </RouterLink>
      ),
      (row) => model(row.model),
    ),
    column(
      'provider',
      (row) => (
        <RouterLink className="underline wrap-anywhere" to={`/providers/${row.provider}`}>
          {provider(row.provider)}
        </RouterLink>
      ),
      (row) => provider(row.provider),
    ),
    column('state', state, (row) => row.state),
    column(
      'calls',
      (row) => numbers(row).calls,
      (row) => (row.ok_10m === null ? null : row.ok_10m + (row.fail_10m ?? 0)),
    ),
    column(
      'failures',
      (row) => numbers(row).failures,
      (row) => row.fail_10m,
    ),
    column(
      'first',
      (row) => numbers(row).first,
      (row) => row.ttfb_ms,
    ),
    column(
      'total',
      (row) => numbers(row).total,
      (row) => row.total_ms,
    ),
  ];
  const table: ColumnDef<RouteHealth>[] = columns.map((c) => ({
    id: c.id,
    header: c.header,
    sortKey: c.id,
    cell: ({ row }) => c.cell(row.original),
  }));

  const key = params.get('sort');
  const sort: Sort | undefined = key
    ? { key, dir: params.get('dir') === 'desc' ? 'desc' : 'asc' }
    : undefined;
  const sorter = columns.find((c) => c.id === key);
  const shown = rows.filter(
    (row) =>
      (!filter.state || row.state === filter.state) &&
      (!filter.model || row.model === filter.model) &&
      (!filter.provider || row.provider === filter.provider),
  );
  if (sorter)
    shown.sort((a, b) => {
      const [x, y] = [sorter.by(a), sorter.by(b)];
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      const up = typeof x === 'number' ? x - Number(y) : x.localeCompare(String(y));
      return sort!.dir === 'asc' ? up : -up;
    });

  // How old the values are when a refresh failed: counted up to the failure.
  const age = health.isError
    ? Math.max(0, Math.round((health.errorUpdatedAt - health.dataUpdatedAt) / 1000))
    : 0;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title={title} description={t('page.health.text')} />
      {health.data === undefined ? (
        <PageState query={health} isEmpty={() => false} empty={{ text: '' }}>
          {() => null}
        </PageState>
      ) : (
        <>
          {health.isError && (
            <div role="status" className="flex min-w-0 flex-col gap-1">
              <p className="font-medium">{t('page.health.stale', { seconds: age })}</p>
              <Failure error={health.error} />
            </div>
          )}
          <FilterBar
            defs={defs}
            value={filter}
            onChange={setFilter}
            labels={{
              filters: t('page.health.filters'),
              any: t('page.health.any'),
              clear: t('page.health.clear'),
              cleared: t('common.controls.cleared'),
            }}
          />
          <DataTable
            columns={table}
            rows={shown}
            rowId={(row) => row.route}
            {...(sort && { sort })}
            onSortChange={(next) =>
              setParams((was) => {
                const to = new URLSearchParams(was);
                to.set('sort', next.key);
                to.set('dir', next.dir);
                return to;
              })
            }
            empty={{ title: t(rows.length ? 'page.health.noMatch' : 'page.health.empty') }}
            labels={{ table: title, loadMore: t('common.loadMore') }}
          />
        </>
      )}
    </div>
  );
}
