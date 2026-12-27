// The users' spaces by size: numbers only, never a path. A space is opened on its own page.
import { Button, DataTable, Field, PageHeader, Select } from '@iraven/odin-ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { api } from '../../api/client';
import type { SpacePage } from '../../api/hooks/templates';
import { useNameOf } from '../../shell/useNameOf';
import { Moment } from '../platform/Moment';
import { bytes, named } from './names';
import { Refused } from './why';

const sorts = ['bytes', 'files', 'changed_at', 'user'] as const;

export default function Spaces({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const [sort, setSort] = useState<(typeof sorts)[number]>('bytes');
  /** The cursors of the pages that were passed: the last is of the page that is shown. */
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const query = useQuery({
    queryKey: ['muninn', 'spaces', sort, cursor ?? ''],
    queryFn: ({ signal }) =>
      api<SpacePage>('GET', '/muninn/v1/admin/spaces', { query: { sort, cursor }, signal }),
  });
  const nameOf = useNameOf(query.data?.spaces.map((one) => one.user) ?? []);
  const next = query.data?.next_cursor;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.spaces.text')} />
      <Field label={t('page.spaces.sort')}>
        <Select
          value={sort}
          onValueChange={(value) => {
            setSort(sorts.find((one) => one === value) ?? 'bytes');
            setCursors([]);
          }}
          options={sorts.map((one) => ({ value: one, label: t(`page.spaces.by.${one}`) }))}
        />
      </Field>
      {(query.data || !query.error) && (
        <DataTable
          rows={query.data?.spaces ?? []}
          rowId={(row) => row.user}
          loading={query.isPending}
          empty={{ title: t('page.spaces.empty'), text: t('page.spaces.emptyText') }}
          labels={{ table: title, loading: t('common.loading') }}
          columns={[
            {
              id: 'user',
              header: t('page.spaces.user'),
              cell: ({ row }) => (
                <Link
                  className="font-medium text-link underline-offset-2 hover:underline focus-visible:underline wrap-anywhere"
                  to={`/spaces/${encodeURIComponent(row.original.user)}`}
                >
                  <bdi>{named(nameOf.said(row.original.user), 100)}</bdi>
                </Link>
              ),
            },
            {
              id: 'files',
              header: t('page.spaces.files'),
              cell: ({ row }) => row.original.files ?? t('page.spaces.notCounted'),
            },
            {
              id: 'bytes',
              header: t('page.spaces.size'),
              cell: ({ row }) => bytes(row.original.bytes, i18n.language),
            },
            {
              id: 'changed',
              header: t('page.spaces.changed'),
              lesser: true,
              cell: ({ row }) =>
                row.original.changed_at ? <Moment at={row.original.changed_at} /> : '',
            },
          ]}
        />
      )}
      <Refused
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
      <div className="flex flex-wrap gap-2">
        {cursors.length > 0 && (
          <Button onClick={() => setCursors(cursors.slice(0, -1))}>
            {t('page.spaces.before')}
          </Button>
        )}
        {next && (
          <Button onClick={() => setCursors([...cursors, next])}>{t('page.spaces.next')}</Button>
        )}
      </div>
    </div>
  );
}
