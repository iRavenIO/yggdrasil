import { Button, DataTable, Field, PageHeader, Select, State } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { api } from '../../api/client';
import type { components } from '../../api/generated/odin';
import { useMember } from '../../auth/useMember';
import { alertWords } from '../../shell/alert-words';
import { PageState } from '../../shell/states';
import { Failure } from '../access/common';
import { useNameOf } from '../../shell/useNameOf';
import { Moment } from './Moment';

type Alert = components['schemas']['Alert'];
type Page = components['schemas']['AlertPage'];
const weights = {
  critical: { tone: 'danger', word: 'alerts.danger' },
  warning: { tone: 'warning', word: 'alerts.warning' },
  info: { tone: 'info', word: 'alerts.info' },
} as const;
const states = ['open', 'acknowledged', 'closed'] as const;

export default function Alerts({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const mayWrite = useMember().can('odin.alerts.write');
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const state = states.find((one) => one === params.get('state'));
  const [error, setError] = useState<unknown>();
  const [working, setWorking] = useState<string>();

  const alerts = useInfiniteQuery({
    queryKey: ['odin', 'alerts', 'list', state ?? ''],
    queryFn: ({ pageParam, signal }) =>
      api<Page>('GET', '/odin/v1/alerts', {
        query: { state, cursor: pageParam || undefined },
        signal,
      }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  const acknowledge = async (id: string) => {
    setWorking(id);
    setError(undefined);
    try {
      await api('POST', `/odin/v1/alerts/${encodeURIComponent(id)}/acknowledge`);
    } catch (failed) {
      setError(failed);
    } finally {
      await client.invalidateQueries({ queryKey: ['odin', 'alerts'] });
      setWorking(undefined);
    }
  };

  const said = (one: Alert) => alertWords(i18n, one.key);
  const nameOf = useNameOf(
    (alerts.data?.pages ?? []).flatMap((page) => page.alerts.map((one) => said(one).id)),
  );
  const when = (value: string) => <Moment at={value} />;
  const columns: ColumnDef<Alert>[] = [
    {
      id: 'severity',
      header: t('page.alerts.severity'),
      cell: ({ row }) => {
        const { tone, word } = weights[row.original.severity];
        return <State tone={tone}>{t(word)}</State>;
      },
      onCard: 'state',
    },
    {
      id: 'words',
      header: t('page.alerts.what'),
      cell: ({ row }) => {
        const { text, id } = said(row.original);
        return (
          <span className="wrap-anywhere">
            {text}
            {id && (
              <bdi className="block text-small font-regular text-text-muted">{nameOf.said(id)}</bdi>
            )}
          </span>
        );
      },
      onCard: 'title',
    },
    {
      id: 'first',
      header: t('page.alerts.first'),
      cell: ({ row }) => when(row.original.first_at),
      wideOnly: 'wide',
    },
    { id: 'last', header: t('page.alerts.last'), cell: ({ row }) => when(row.original.last_at) },
    {
      id: 'count',
      header: t('page.alerts.count'),
      cell: ({ row }) => row.original.count.toLocaleString(i18n.language),
      align: 'end',
    },
    {
      id: 'state',
      // Mostly a button, which says itself what it does.
      header: t('page.catalogue.state'),
      align: 'end',
      onCard: 'plain',
      cell: ({ row: { original: one } }) =>
        mayWrite && one.state === 'open' ? (
          <Button
            loading={working === one.id}
            aria-label={t('page.alerts.acknowledgeOf', { name: said(one).text })}
            onClick={() => void acknowledge(one.id)}
          >
            {t('page.alerts.acknowledge')}
          </Button>
        ) : (
          t(`page.alerts.state_${one.state}`)
        ),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.alerts.text')} />
      <Field label={t('page.catalogue.state')}>
        <Select
          value={state ?? 'all'}
          onValueChange={(next) => setParams(next === 'all' ? {} : { state: next })}
          options={['all', ...states].map((value) => ({
            value,
            label: t(`page.alerts.state_${value}`),
          }))}
        />
      </Field>
      <Failure error={error} />
      <PageState
        query={alerts}
        isEmpty={(data) => data.pages.every((page) => page.alerts.length === 0)}
        empty={{
          title: t('page.alerts.empty'),
          text: t(state ? 'page.alerts.emptyState' : 'page.alerts.emptyText'),
          action: state && (
            <Button onClick={() => setParams({})}>{t('page.alerts.showAll')}</Button>
          ),
        }}
      >
        {(data) => (
          <DataTable
            columns={columns}
            rows={data.pages.flatMap((page) => page.alerts)}
            rowId={(one) => one.id}
            hasMore={alerts.hasNextPage}
            onLoadMore={() => void alerts.fetchNextPage()}
            empty={{ title: t('page.alerts.empty') }}
            labels={{ table: title, loadMore: t('common.loadMore') }}
          />
        )}
      </PageState>
    </div>
  );
}
