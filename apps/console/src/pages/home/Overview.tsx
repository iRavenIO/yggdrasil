import { locale } from '../../locale';
// The overview: a sentence, what needs attention, then how things run.
import { Button, Card, ErrorState, Link, Menu, PageHeader, Skeleton } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useSearchParams } from 'react-router';

import { useKeys } from '../../api/hooks/heimdall';
import { useNames, useProviders } from '../../api/hooks/huginn';
import { errorLabels, shown } from '../../api/errors';
import { useMember } from '../../auth/useMember';
import { isOffline, offlineError } from '../../shell/states';
import { zone } from '../meter/days';
import { Attention } from './Attention';
import { marksOf } from './figures';
import { itemsOf } from './items';
import { Changes, Ceilings, first, FirstHour } from './Lists';
import { Part } from './Part';
import { useAttention, useChanges, useFullest, useHours } from './queries';
import { Trend } from './Trend';

/** The lengths of time that can be chosen. The last is the usual one and is not in the address. */
const lengths = [6, 12, 24];

/** The day and the time, as this browser writes them. */
const written = (at: Date) => {
  const write = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale(), options).format(at);
  return [
    write({ weekday: 'long', day: 'numeric', month: 'long' }),
    write({ timeStyle: 'short' }),
  ].join(', ');
};

export default function Overview({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const member = useMember();
  const [params, setParams] = useSearchParams();
  const count = lengths.find((one) => String(one) === params.get('hours')) ?? 24;
  const alerts = useAttention();
  // Calls and ceilings are Huginn's. Without it their parts are not there.
  const huginn = member.isOn('huginn');
  const hours = useHours(huginn);
  const ceilings = useFullest(huginn);
  const record = member.can('odin.events.read');
  const changes = useChanges(record);
  const items = alerts.data ? itemsOf(alerts.data.alerts) : undefined;
  // No call in all the days that were read: nothing to draw, only the next step.
  const quiet = hours.data?.rows.every((row) => row.calls === 0) === true;

  const done = useDone(quiet);
  const next = quiet ? first.find((step) => !done[step.id]) : undefined;

  let heading = title;
  if (items?.length) {
    const many = items.length;
    heading = t('page.overview.attention', {
      count: many,
      number: many >= 2 && many <= 10 ? t(`page.overview.number.${many}`) : String(many),
    });
  } else if (items && !(huginn && hours.isPending)) {
    heading = next ? t(`page.overview.first.head_${next.id}`) : t('page.overview.well');
  }
  const read = [alerts, ...(huginn ? [hours, ceilings] : []), ...(record ? [changes] : [])];
  const waits = read.some((one) => one.isPending && !isOffline(one));
  // One reason, one card: not the same words in each part.
  const nothing = read.every((one) => one.data === undefined && (one.error || isOffline(one)));

  // The time of what is shown: it stands still when nothing new comes.
  const asOf = new Date(alerts.dataUpdatedAt || Date.now());
  const marks =
    hours.data && !quiet && changes.data
      ? marksOf(changes.data, zone(), new Date(), count).map(({ one }) => one.id)
      : [];

  const parts = () => (
    <>
      {items?.length !== 0 && (
        <Part
          title={t('page.overview.alerts')}
          unseen
          query={alerts}
          waiting={
            <div className="rounded-card border border-border bg-card p-4">
              <Skeleton label={null} count={5} />
            </div>
          }
        >
          {() => <Attention items={items!} />}
        </Part>
      )}
      {quiet && <FirstHour done={done} main={items?.length === 0} />}
      {huginn && !quiet && (
        <Part title={t('page.overview.last', { count })} unseen query={hours} waiting={<Figures />}>
          {(data) => (
            <Trend
              rows={data.rows}
              count={count}
              changes={changes.isLoading ? undefined : (changes.data ?? [])}
            />
          )}
        </Part>
      )}
      {(huginn || record) && (
        <div
          className={`grid min-w-0 grid-cols-1 items-start gap-3 ${huginn ? 'lg:grid-cols-2' : ''}`}
        >
          {huginn && (
            <Part title={t('page.overview.ceilings')} query={ceilings}>
              {(list) => <Ceilings list={list} />}
            </Part>
          )}
          {record && (
            <Part title={t('page.overview.changes')} query={changes}>
              {(events) => <Changes events={events} marks={marks} />}
            </Part>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title={heading}
        description={
          <span className="flex flex-wrap gap-x-3">
            <time dateTime={asOf.toISOString()}>{written(asOf)}</time>
            {items?.length === 0 && <span>{t('page.overview.none')}</span>}
            <Link asChild>
              <RouterLink to="/alerts">{t('page.overview.all')}</RouterLink>
            </Link>
            {/* Once for all parts. */}
            <span role="status" className="sr-only motion-reduce:not-sr-only">
              {waits && t('common.loading')}
            </span>
          </span>
        }
        actions={
          huginn &&
          !quiet && (
            <Menu
              trigger={<Button>{t('page.overview.hours', { count })}</Button>}
              items={[
                {
                  id: 'hours',
                  label: t('page.overview.range'),
                  value: String(count),
                  options: lengths.map((one) => ({
                    value: String(one),
                    label: t('page.overview.hours', { count: one }),
                  })),
                  onValueChange: (value) => setParams(value === '24' ? {} : { hours: value }),
                },
              ]}
            />
          )
        }
      />
      {nothing ? (
        <ErrorState
          error={isOffline(alerts) ? offlineError(t) : shown(i18n, alerts.error)}
          onRetry={() => read.forEach((one) => void one.refetch())}
          retrying={read.some((one) => one.isFetching)}
          labels={{
            ...errorLabels(t),
            title: t('page.overview.notRead'),
            ...(!isOffline(alerts) && { kept: t('common.kept') }),
          }}
        />
      ) : (
        parts()
      )}
    </div>
  );
}

/** Four numbers and the chart, as high as they will be. */
function Figures() {
  const { t } = useTranslation();
  return (
    <>
      <Skeleton label={null} shape="cards" />
      <Card level={3} title={t('page.overview.chart')}>
        <Skeleton label={null} shape="chart" />
      </Card>
    </>
  );
}

/** Which steps of the first hour are taken; read only while there is no call to show. */
function useDone(quiet: boolean): Record<string, boolean> {
  const member = useMember();
  const catalogue = quiet && member.can('huginn.catalog.read');
  const providers = useProviders(catalogue);
  const names = useNames(catalogue);
  const keys = useKeys('installation', quiet && member.can('heimdall.keys.read'));
  return {
    provider: (providers.data?.length ?? 0) > 0,
    name: (names.data?.length ?? 0) > 0,
    key: keys.data?.pages.some((page) => (page.keys?.length ?? 0) > 0) === true,
  };
}
