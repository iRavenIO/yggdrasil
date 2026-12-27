import { locale } from '../locale';
// What a name, or a part of the installation, was used for today: what the meter says, and no more.
// Each question is asked by itself, so that one that fails takes only its own figures.
import { useTranslation } from 'react-i18next';

import { useUsage } from '../api/hooks/huginn';
import { useMember } from '../auth/useMember';
import { dollars, exact } from '../pages/meter/amounts';
import { today, zone } from '../pages/meter/days';

export interface TodayUseProps {
  /** The names whose calls are counted; every call when left out. */
  names?: string[] | undefined;
  filter?: { user?: string; group?: string; key?: string };
}

type Query = ReturnType<typeof useUsage>;

export function TodayUse(props: TodayUseProps) {
  const member = useMember();
  return member.can('huginn.usage.read') ? <Figures {...props} /> : null;
}

function Figures({ names, filter }: TodayUseProps) {
  const { t } = useTranslation();
  const tz = zone();
  const day = today(tz);
  const asked = { from: day, to: day, tz, ...filter };
  const totals = useUsage({ ...asked, group_by: 'name' });
  const people = useUsage({ ...asked, group_by: 'name,user' });
  const keys = useUsage({ ...asked, group_by: 'name,key' });
  const tooLarge = t('page.meter.tooLarge');

  const said = (query: Query, read: (rows: NonNullable<Query['data']>['rows']) => string) => {
    if (query.isPending) return t('common.loading');
    if (!query.data) return t('change.today.unknown');
    return read(query.data.rows.filter((row) => !names || names.includes(row.name ?? '')));
  };
  const number = (n: number) => (exact(n) ? new Intl.NumberFormat(locale()).format(n) : tooLarge);
  const distinct = (values: (string | undefined)[]) => new Set(values.filter(Boolean)).size;
  const figures = [
    ['calls', said(totals, (rows) => number(rows.reduce((sum, row) => sum + row.calls, 0)))],
    [
      'cost',
      said(totals, (rows) =>
        dollars(
          rows.reduce((sum, row) => sum + row.credits, 0),
          tooLarge,
        ),
      ),
    ],
    ['people', said(people, (rows) => number(distinct(rows.map((row) => row.user))))],
    ['keys', said(keys, (rows) => number(distinct(rows.map((row) => row.key))))],
  ] as const;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="text-body font-semibold">{t('change.today.title')}</h3>
      <dl className="grid min-w-0 grid-cols-2 gap-2">
        {figures.map(([id, value]) => (
          <div key={id} className="min-w-0">
            <dt className="text-small text-text-muted">{t(`change.today.${id}`)}</dt>
            <dd className="text-lead font-semibold wrap-anywhere">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-small text-text-muted">{t('change.today.estimate')}</p>
    </div>
  );
}
