// Two to five experiments side by side, and the items on which their scores differ.
import { DataTable } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { useComparison } from '../../api/hooks/quality';
import type { Comparison } from '../../api/hooks/quality';
import { traceId } from '../../api/hooks/saga';
import { duration } from '../../shell/duration';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Empty, PageState } from '../../shell/states';
import { dollars } from '../meter/amounts';
import { Averages, useValue } from './common';

type Side = Comparison['experiments'][number];

export default function CompareExperiments() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const ids = [...new Set((params.get('ids') ?? '').split(','))].filter(traceId);
  const fits = ids.length >= 2 && ids.length <= 5;
  const both = useComparison(ids);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ObjectHeader
        list={{ to: '/experiments', label: t('nav.experiments') }}
        name={t('page.quality.experiments.comparison')}
        line={t('page.quality.experiments.comparisonText')}
      />
      {fits ? (
        <PageState
          query={both}
          isEmpty={() => false}
          empty={{ text: '' }}
          shape="table"
          what={t('page.quality.experiments.comparisonNotRead')}
        >
          {(all) => <Shown all={all} />}
        </PageState>
      ) : (
        <Empty text={t('page.quality.experiments.chooseSome')} />
      )}
    </div>
  );
}

function Shown({ all }: { all: Comparison }) {
  const { t, i18n } = useTranslation();
  const say = useValue();
  const dash = <span className="text-text-3">{t('common.dash')}</span>;
  const count = (value: number) => value.toLocaleString(i18n.language);
  const sides: ColumnDef<Side>[] = [
    {
      id: 'name',
      header: t('page.catalogue.name'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => <bdi className="font-semibold">{row.original.name}</bdi>,
    },
    {
      id: 'scores',
      header: t('page.quality.experiments.averages'),
      cell: ({ row }) => <Averages of={row.original.scores} />,
    },
    {
      id: 'rows',
      header: t('page.quality.experiments.rows'),
      align: 'end',
      cell: ({ row }) => count(row.original.rows),
    },
    {
      id: 'errors',
      header: t('page.quality.experiments.failed'),
      align: 'end',
      cell: ({ row }) => count(row.original.errors),
    },
    {
      id: 'ms',
      header: t('page.quality.experiments.averageTime'),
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
  type Differ = Comparison['differ'][number];
  const differ: ColumnDef<Differ>[] = [
    {
      id: 'item',
      header: t('page.quality.datasets.item'),
      cut: true,
      onCard: 'title',
      cell: ({ row }) => <bdi className="font-mono text-code">{row.original.item}</bdi>,
    },
    ...all.experiments.map((one): ColumnDef<Differ> => ({
      id: one.id,
      header: one.name,
      cell: ({ row }) =>
        row.original.scores[one.id]
          ?.map((score) => t('page.quality.scored', { name: score.name, value: say(score.value) }))
          .join(', ') || dash,
    })),
  ];
  return (
    <>
      <DataTable
        columns={sides}
        rows={all.experiments}
        rowId={(one) => one.id}
        empty={{ title: t('page.quality.experiments.empty') }}
        labels={{ table: t('page.quality.experiments.comparison') }}
      />
      <section className="flex min-w-0 flex-col gap-3">
        <h2 className="text-lead font-semibold">{t('page.quality.experiments.differ')}</h2>
        {all.truncated && (
          <p role="note" className="text-text-muted">
            {t('page.quality.experiments.differCut', { count: 500 })}
          </p>
        )}
        <DataTable
          columns={differ}
          rows={all.differ}
          rowId={(one) => one.item}
          empty={{ title: t('page.quality.experiments.noneDiffer') }}
          labels={{ table: t('page.quality.experiments.differ') }}
        />
      </section>
    </>
  );
}
