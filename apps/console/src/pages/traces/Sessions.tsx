// The sessions, and one session with its traces in order of time.
import { DataTable, PageHeader, Tabs } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';

import { errorLabels } from '../../api/errors';
import { traceId, useSession, useSessions } from '../../api/hooks/saga';
import type { Session, Trace } from '../../api/hooks/saga';
import { useMember } from '../../auth/useMember';
import { NotFound, PageState } from '../../shell/states';
import { dollars } from '../meter/amounts';
import { moment, pathOf, tableState } from './common';
import { Filters, useFilter } from './Filters';
import { SessionConversation } from './SessionConversation';
import { TraceTable } from './TraceTable';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { useNameOf } from '../../shell/useNameOf';

export default function Sessions({ title }: { title: string }) {
  const { id } = useParams();
  if (id === undefined) return <List title={title} />;
  if (!traceId(id)) return <NotFound />;
  return <One key={id} id={id} title={title} />;
}

function List({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { query } = useFilter();
  const list = useSessions(query);
  const nameOf = useNameOf(
    (list.data?.pages ?? []).flatMap((page) => page.sessions.map((one) => one.user)),
  );
  const column = (id: string, cell: (row: Session) => React.ReactNode): ColumnDef<Session> => ({
    id,
    header: t(`page.sessions.column.${id}`),
    cell: ({ row }) => cell(row.original),
  });
  const columns: ColumnDef<Session>[] = [
    column('session', (row) => {
      const to = pathOf('sessions', row.session);
      const name = <bdi>{row.session}</bdi>;
      return to ? (
        <RouterLink className="wrap-anywhere hover:underline" to={to}>
          {name}
        </RouterLink>
      ) : (
        name
      );
    }),
    column('user', (row) => <bdi>{nameOf.said(row.user)}</bdi>),
    column('first', (row) => <bdi>{moment(row.first_at)}</bdi>),
    column('last', (row) => <bdi>{moment(row.last_at)}</bdi>),
    { ...column('traces', (row) => row.traces), align: 'end' },
    {
      ...column('cost', (row) => <bdi>{dollars(row.credits, t('page.meter.tooLarge'))}</bdi>),
      align: 'end',
    },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.sessions.text')} />
      <Filters />
      <DataTable
        columns={columns}
        rows={list.data?.pages.flatMap((page) => page.sessions) ?? []}
        rowId={(row) => row.session}
        {...tableState(i18n, list)}
        onRetry={() => void list.refetch()}
        hasMore={list.hasNextPage}
        onLoadMore={() => void list.fetchNextPage()}
        onRowOpen={(row) => {
          const to = pathOf('sessions', row.session);
          if (to) void navigate(to);
        }}
        empty={{ title: t('page.sessions.empty'), text: t('page.sessions.emptyText') }}
        labels={{
          table: title,
          loading: t('common.loading'),
          loadMore: t('common.loadMore'),
          columns: t('page.traces.columns'),
          error: errorLabels(t),
        }}
      />
    </div>
  );
}

function One({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation();
  const query = useSession(id);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ObjectHeader
        list={{ to: '/sessions', label: title }}
        id={id}
        name={id}
        line={t('page.sessions.one')}
      />
      <PageState
        query={query}
        isEmpty={(page) => page.traces.length === 0}
        empty={{ text: t('page.sessions.noTraces') }}
      >
        {(page) => (
          <>
            {page.truncated && (
              <p role="note" className="text-body text-text-muted">
                {t('page.sessions.truncated', { count: page.traces.length })}
              </p>
            )}
            <Views traces={page.traces} />
          </>
        )}
      </PageState>
    </div>
  );
}

/** The traces as a table or as one conversation; the choice is in the address. */
function Views({ traces }: { traces: Trace[] }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const mayRead = useMember().can('saga.content.read');
  const ordered = useMemo(
    () => [...traces].sort((a, b) => Date.parse(a.first_at) - Date.parse(b.first_at)),
    [traces],
  );
  const list = (
    <TraceTable
      label={t('page.sessions.traces')}
      empty={t('page.sessions.noTraces')}
      rows={ordered}
    />
  );
  if (!mayRead) {
    return (
      <>
        <p role="note" className="text-body text-text-muted wrap-anywhere">
          {t('page.sessions.noContent')}
        </p>
        {list}
      </>
    );
  }
  return (
    <Tabs
      value={params.get('view') === 'conversation' ? 'conversation' : 'list'}
      onValueChange={(id) => {
        const next = new URLSearchParams(params);
        if (id === 'conversation') next.set('view', id);
        else next.delete('view');
        setParams(next);
      }}
      labels={{ list: t('page.sessions.views') }}
      tabs={[
        { id: 'list', label: t('page.sessions.asList'), content: list },
        {
          id: 'conversation',
          label: t('page.sessions.asConversation'),
          content: <SessionConversation traces={ordered} />,
        },
      ]}
    />
  );
}
