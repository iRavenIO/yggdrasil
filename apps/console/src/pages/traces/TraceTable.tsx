import { DataTable, Path } from '@iraven/odin-ui';
import type { ColumnDef, DataTableProps } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate } from 'react-router';

import { partLabels } from '../../shell/part';
import { errorLabels } from '../../api/errors';
import type { Trace } from '../../api/hooks/saga';
import { dollars } from '../meter/amounts';
import { drawnState, pathOfList } from '../trace/path';
import { moment, pathOf } from './common';
import { Outcome, wentOf } from './Outcome';
import { seconds } from '../../shell/duration';
import { useNameOf } from '../../shell/useNameOf';

type Props = Pick<
  DataTableProps<Trace>,
  'rows' | 'loading' | 'error' | 'hasMore' | 'onLoadMore' | 'chooserIn'
> & {
  label: string;
  empty: string | DataTableProps<Trace>['empty'];
  onRetry?: () => void;
};

const focused =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

export function TraceTable({ label, empty, ...table }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const nameOf = useNameOf((table.rows ?? []).map((one) => one.user));
  const column = (id: string, cell: (row: Trace) => React.ReactNode): ColumnDef<Trace> => ({
    id,
    header: t(`page.traces.column.${id}`),
    cell: ({ row }) => cell(row.original),
  });
  const path = (row: Trace) => {
    const found = row.call && pathOfList(row.call);
    if (!found) return null;
    return (
      <Path
        label={t('page.trace.path')}
        stations={found.stations.map((at) => ({
          id: at.station,
          label: t(`page.trace.station.${at.station}`),
          state: drawnState(at),
          words: t(`page.trace.state.${drawnState(at)}`),
        }))}
      />
    );
  };
  const none = <span className="text-text-3">{t('common.dash')}</span>;
  const cost = (row: Trace) => dollars(row.credits, t('page.meter.tooLarge'));
  const right = (one: ColumnDef<Trace>): ColumnDef<Trace> => ({ ...one, align: 'end' });
  // On a phone a call is a card: what for, how it went, when and who. The rest is on its page.
  const hidden = (one: ColumnDef<Trace>): ColumnDef<Trace> => ({ ...one, onCard: 'hidden' });
  // What few people look for is left out until it is chosen; then a phone has it too.
  const later = (one: ColumnDef<Trace>): ColumnDef<Trace> => ({
    ...one,
    hideable: true,
    offAtFirst: true,
  });
  const columns: ColumnDef<Trace>[] = [
    {
      ...column('at', (row) => <bdi className="tabular-nums">{moment(row.first_at)}</bdi>),
      onCard: 'plain',
    },
    {
      ...column('name', (row) => {
        const to = pathOf('traces', row.trace);
        const name = <bdi>{row.root_name || row.trace}</bdi>;
        return to ? (
          <RouterLink className={`rounded-badge wrap-anywhere hover:underline ${focused}`} to={to}>
            {name}
          </RouterLink>
        ) : (
          name
        );
      }),
      onCard: 'title',
      cut: true,
    },
    {
      ...column('user', (row) => <bdi>{row.user ? nameOf.said(row.user) : none}</bdi>),
      onCard: 'end',
      cut: 'last',
    },
    {
      ...hidden(column('models', (row) => <bdi>{row.models.slice(0, 5).join(', ') || none}</bdi>)),
      cut: 'first',
      wideOnly: true,
    },
    hidden(right(column('duration', (row) => <bdi>{seconds(t, row.ms)}</bdi>))),
    hidden(right(column('cost', (row) => <bdi>{cost(row)}</bdi>))),
    {
      ...column('outcome', (row) => (
        <Outcome went={wentOf(row)} calls={row.call?.stands_for ?? 0} />
      )),
      onCard: 'state',
    },
    later(column('path', path)),
    later(column('session', (row) => <bdi>{row.session}</bdi>)),
    later(right(column('spans', (row) => row.spans))),
    later(
      column('scores', (row) => (
        <span className="flex flex-wrap gap-3">
          {row.scores.slice(0, 5).map((score, index) => (
            <span key={index} className="flex gap-1">
              <bdi>{score.name}</bdi>
              <bdi>{score.value}</bdi>
            </span>
          ))}
        </span>
      )),
    ),
  ];
  return (
    <DataTable
      {...table}
      columns={columns}
      storageKey="odin.traces.columns"
      rowId={(row) => row.trace}
      onRowOpen={(row) => {
        const to = pathOf('traces', row.trace);
        if (to) void navigate(to);
      }}
      empty={typeof empty === 'string' ? { title: empty } : empty}
      labels={{
        table: label,
        loading: t('common.loading'),
        loadMore: t('common.loadMore'),
        columns: t('page.traces.columns'),
        ...partLabels(t),
        error: {
          ...errorLabels(t),
          title: t('page.traces.notRead'),
          ...(table.error?.code !== 'offline' && { kept: t('common.kept') }),
        },
      }}
    />
  );
}
