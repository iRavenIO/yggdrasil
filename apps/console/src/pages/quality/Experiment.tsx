// One experiment: how far it is, what it was given, and its rows.
import { Button, Card, DataTable, Link, PageHeader, Progress as Bar } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate } from 'react-router';

import { ApiError } from '../../api/client';
import { errorLabels, shown } from '../../api/errors';
import {
  remove,
  steer,
  useDataset,
  useExperiment,
  useJudges,
  useRows,
} from '../../api/hooks/quality';
import type { Experiment as OneExperiment, ExperimentRow } from '../../api/hooks/quality';
import { useMember } from '../../auth/useMember';
import { duration } from '../../shell/duration';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Missing, PageState } from '../../shell/states';
import { useNameOf } from '../../shell/useNameOf';
import { Facts, When } from '../access/common';
import { dollars } from '../meter/amounts';
import { Delete, Refusal, TraceLink, useSave, useValue } from './common';
import { Progress } from './Experiments';

export default function Experiment({ id }: { id: string }) {
  const { t } = useTranslation();
  const me = useMember();
  const navigate = useNavigate();
  const one = useExperiment(id);
  const save = useSave();
  if (one.error instanceof ApiError && one.error.status === 404) {
    return (
      <Missing
        back="/experiments"
        title={t('page.quality.experiments.missing')}
        text={t('page.quality.missingText')}
      />
    );
  }
  const going = one.data?.state === 'queued' || one.data?.state === 'running';
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!one.data && <PageHeader title={t('nav.experiments')} />}
      <PageState
        query={one}
        isEmpty={() => false}
        empty={{ text: '' }}
        what={t('page.quality.experiments.oneNotRead')}
      >
        {(data) => (
          <>
            <ObjectHeader
              list={{ to: '/experiments', label: t('nav.experiments') }}
              id={data.id}
              name={data.name}
              line={<Progress of={data} />}
              actions={
                me.can('saga.evals.write') && (
                  <>
                    {data.state !== 'finished' && (
                      <Button
                        loading={save.busy}
                        onClick={() => void save.run(() => steer(id, going ? 'stop' : 'continue'))}
                      >
                        {t(
                          going
                            ? 'page.quality.experiments.stop'
                            : 'page.quality.experiments.continue',
                        )}
                      </Button>
                    )}
                    <Delete
                      variant="danger"
                      name={data.name}
                      text={t('page.quality.experiments.deleteText')}
                      onDelete={() => remove('experiments', id)}
                      onDone={() => void navigate('/experiments')}
                    />
                  </>
                )
              }
            />
            <Refusal error={save.error} />
            <Given one={data} />
            <Rows one={data} />
          </>
        )}
      </PageState>
    </div>
  );
}

function Given({ one }: { one: OneExperiment }) {
  const { t, i18n } = useTranslation();
  const dataset = useDataset(one.dataset);
  const judges = useJudges(one.judges.length > 0);
  const { said } = useNameOf([one.made_by]);
  const { target, settings } = one;
  const count = (value: number) => value.toLocaleString(i18n.language);
  const { prompt } = target;
  return (
    <Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Bar
          label={t('page.quality.experiments.doneOf', {
            done: count(one.done),
            total: count(one.total),
          })}
          value={one.done}
          max={Math.max(one.total, 1)}
          labels={{ value: (percent) => t('page.quality.experiments.percent', { percent }) }}
        />
        <Facts
          of={[
            [
              t('page.quality.experiments.dataset'),
              <Link key="dataset" asChild>
                <RouterLink
                  to={`/datasets/${encodeURIComponent(one.dataset)}?version=${one.dataset_version}`}
                >
                  {t('page.quality.experiments.datasetAt', {
                    name: dataset.data?.name ?? one.dataset,
                    version: one.dataset_version,
                  })}
                </RouterLink>
              </Link>,
            ],
            [
              t('page.quality.experiments.model'),
              <bdi key="model">{target.name ?? target.model}</bdi>,
            ],
            ...(prompt
              ? [
                  [
                    t('page.quality.experiments.prompt'),
                    <Link key="prompt" asChild>
                      <RouterLink
                        to={`/prompts/${encodeURIComponent(prompt.name)}?version=${prompt.version}`}
                      >
                        {t('page.quality.experiments.datasetAt', {
                          name: prompt.name,
                          version: prompt.version,
                        })}
                      </RouterLink>
                    </Link>,
                  ] satisfies [string, ReactNode],
                ]
              : []),
            ...(settings.temperature !== undefined
              ? [
                  [
                    t('page.quality.experiments.temperature'),
                    String(settings.temperature),
                  ] satisfies [string, string],
                ]
              : []),
            ...(settings.max_tokens !== undefined
              ? [
                  [t('page.quality.experiments.tokens'), count(settings.max_tokens)] satisfies [
                    string,
                    string,
                  ],
                ]
              : []),
            [
              t('nav.judges'),
              one.judges
                .map((id) => judges.data?.judges.find((judge) => judge.id === id)?.name ?? id)
                .join(', ') || t('common.none'),
            ],
            [t('page.quality.experiments.failed'), count(one.failed)],
            [t('page.quality.prompts.madeBy'), said(one.made_by)],
            [t('page.quality.prompts.made'), <When key="at" at={one.created_at} />],
          ]}
        />
      </div>
    </Card>
  );
}

const faults = [
  'prompt_variable_missing',
  'prompt_not_found',
  'input_unreadable',
  'call_failed',
  'no_answer',
];

function Rows({ one }: { one: OneExperiment }) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const list = useRows(one.id, one.done);
  const say = useValue();
  const dash = <span className="text-text-3">{t('common.dash')}</span>;
  const columns: ColumnDef<ExperimentRow>[] = [
    {
      id: 'trace',
      header: t('page.quality.experiments.call'),
      cut: true,
      onCard: 'title',
      cell: ({ row: { original: row } }) =>
        row.trace ? <TraceLink id={row.trace} /> : <bdi>{row.item}</bdi>,
    },
    ...(me.can('saga.content.read')
      ? [
          {
            id: 'output',
            header: t('page.quality.experiments.answer'),
            cut: true,
            cell: ({ row }) => row.original.output?.slice(0, 300) || dash,
          } satisfies ColumnDef<ExperimentRow>,
        ]
      : []),
    {
      id: 'scores',
      header: t('nav.scores'),
      cell: ({ row: { original: row } }) =>
        row.error ? (
          <span className="text-danger">
            {faults.includes(row.error)
              ? t(`page.quality.experiments.fault.${row.error}`)
              : row.error}
          </span>
        ) : (
          row.scores
            .map((score) => t('page.quality.scored', { name: score.name, value: say(score.value) }))
            .join(', ') || dash
        ),
    },
    {
      id: 'ms',
      header: t('page.trace.took'),
      align: 'end',
      cell: ({ row }) => duration(t, row.original.ms),
    },
    {
      id: 'credits',
      header: t('page.trace.cost'),
      align: 'end',
      cell: ({ row }) => dollars(row.original.credits, t('page.meter.tooLarge')),
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={list.data?.pages.flatMap((page) => page.rows) ?? []}
      rowId={(row) => row.item}
      loading={list.isPending}
      {...(list.error && { error: shown(i18n, list.error) })}
      onRetry={() => void list.refetch()}
      hasMore={list.hasNextPage}
      onLoadMore={() => void list.fetchNextPage()}
      empty={{
        title: t('page.quality.experiments.noRows'),
        text: t('page.quality.experiments.noRowsText'),
      }}
      labels={{
        table: t('page.quality.experiments.rows'),
        loading: t('common.loading'),
        loadMore: t('common.loadMore'),
        error: { ...errorLabels(t), title: t('page.quality.experiments.rowsNotRead') },
      }}
    />
  );
}
