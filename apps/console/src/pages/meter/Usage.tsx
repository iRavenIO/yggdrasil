import { locale } from '../../locale';
import {
  Button,
  Card,
  ChartLegend,
  DataTable,
  NumberTile,
  NumberTiles,
  PageHeader,
  Skeleton,
  StackedBar,
  Tabs,
  gathered,
} from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import { detail, errorLabels, shown } from '../../api/errors';
import { useCalls, useUsage } from '../../api/hooks/huginn';
import type { UsageCall, UsageQuery, UsageRow, UsageTotals } from '../../api/hooks/huginn';
import { PageState } from '../../shell/states';
import { count, dollars, dollarsShort, exact } from './amounts';
import { courseOf, filterKeys, groupable } from './course';
import type { Group } from './course';
import { csv, download } from './csv';
import { addDays, readDay, today, zone } from './days';
import { partLabels } from '../../shell/part';
import { useNameOf } from '../../shell/useNameOf';
import { UsageFilters } from './UsageFilters';

const measures = [
  'calls',
  'input_token',
  'cached_input_token',
  'cache_write_token',
  'output_token',
  'reasoning_token',
  'image',
  'audio_second',
  'video_second',
  'character',
  'request',
  'credits',
  'guard_credits',
  'saved_credits',
] as const;
type Measure = (typeof measures)[number];
const money = (measure: Measure) => measure.endsWith('credits');

/** How one measure is written, in the table, in the CSV and in the totals alike. */
function useMeasure() {
  const { t } = useTranslation();
  const tooLarge = t('page.meter.tooLarge');
  return (of: UsageTotals, measure: Measure) => {
    if (money(measure)) return dollars(of[measure], tooLarge);
    // Seconds are not whole numbers.
    if (measure.endsWith('_second')) return String(of[measure]);
    return count(of[measure], tooLarge);
  };
}

function Amount({ credits }: { credits: number }) {
  const { t } = useTranslation();
  return (
    <span title={exact(credits) ? t('page.meter.credits', { credits }) : undefined}>
      <bdi>{dollars(credits, t('page.meter.tooLarge'))}</bdi>
    </span>
  );
}

// What the address says is read here; a value that is not known is left out.
function read(params: URLSearchParams) {
  const tz = zone();
  const to = readDay(params.get('to')) ?? today(tz);
  const from = readDay(params.get('from')) ?? addDays(to, -29);
  const asked = params.get('group_by');
  const known = [...new Set((asked ?? '').split(','))].flatMap((one) =>
    groupable.filter((group) => group === one),
  );
  // "none" is the choice of no grouping. A text that names no grouping is as if nothing was said.
  const groups: Group[] = asked === 'none' ? [] : known.length ? known.slice(0, 3) : ['day'];
  const filters: Partial<Record<(typeof filterKeys)[number], string>> = {};
  for (const key of filterKeys) {
    const value = params.get(key);
    if (value && value.length <= 256) filters[key] = value;
  }
  return { tz, from, to, groups, filters };
}

export default function Usage({ title }: { title: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { tz, from, to, groups, filters } = read(params);
  const tab = params.get('tab') === 'calls' ? 'calls' : 'sums';

  const write = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value === null) next.delete(name);
      else next.set(name, value);
    }
    if (next.toString() !== params.toString()) setParams(next);
  };
  const choose = (group: Group, on: boolean) => {
    const next = on ? [...groups, group] : groups.filter((one) => one !== group);
    write({ group_by: next.join(',') || 'none' });
  };
  const query = { from, to, tz, ...filters };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title={title}
        description={
          <>
            <span>{t('page.usage.text')}</span> <span>{t('page.usage.zone', { zone: tz })}</span>
          </>
        }
      />
      <Tabs
        value={tab}
        onValueChange={(id) => write({ tab: id === 'calls' ? 'calls' : null })}
        labels={{ list: title }}
        beside={
          <UsageFilters
            from={from}
            to={to}
            onRange={(range) => write({ from: range?.from ?? null, to: range?.to ?? null })}
            groups={tab === 'sums' ? groups : undefined}
            onGroup={choose}
          />
        }
        tabs={[
          {
            id: 'sums',
            label: t('page.usage.sums'),
            content: (
              <Sums
                title={title}
                groups={groups}
                more={
                  <Button onClick={() => write({ from: addDays(to, -89), to })}>
                    {t('page.usage.longer')}
                  </Button>
                }
                query={{ ...query, group_by: groups.join(',') || undefined }}
              />
            ),
          },
          { id: 'calls', label: t('page.usage.calls'), content: <Calls tz={tz} query={query} /> },
        ]}
      />
    </div>
  );
}

/** A question that is too wide says what to narrow. */
function Narrow({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!(error instanceof ApiError) || error.code !== 'invalid_request') return null;
  const field = detail(error.details, 'field');
  if (field !== 'group_by' && field !== 'from') return null;
  return (
    <p role="alert" className="text-body text-danger">
      {t(field === 'from' ? 'page.usage.narrowRange' : 'page.usage.narrowGroups')}
    </p>
  );
}

/** What a person asks first, as the numbers of the page; the rest stands under them. */
const firstMeasures = ['credits', 'calls', 'input_token', 'output_token'] as const;
const otherMeasures = measures.filter((one) => !firstMeasures.some((first) => first === one));

/** A day in words: short on an axis, whole in a table. What is no day stays as it is. */
function dayWords(text: string, long: boolean, year = long) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return new Intl.DateTimeFormat(locale(), {
    day: 'numeric',
    month: long ? 'long' : 'short',
    ...(year && { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(new Date(`${text}T00:00:00Z`));
}

function Sums(props: {
  title: string;
  groups: Group[];
  query: UsageQuery;
  /** What to do where there is nothing. */
  more: ReactNode;
}) {
  const { title, groups, query, more } = props;
  const { t, i18n } = useTranslation();
  const usage = useUsage(query);
  const measure = useMeasure();
  const nameOf = useNameOf(
    (usage.data?.rows ?? []).flatMap((row) => groups.map((group) => row[group])),
  );
  const groupText = (row: UsageRow, group: Group) =>
    row[group] ? nameOf.said(row[group]) : t('page.usage.noValue');

  // Separators on the screen only; the file holds the plain numbers.
  const grouped = (text: string) =>
    /^\d+$/.test(text) && Number.isSafeInteger(Number(text))
      ? Number(text).toLocaleString(i18n.language)
      : text;
  const empty = otherMeasures.filter((one) => usage.data?.rows.every((row) => row[one] === 0));
  const written = (of: UsageTotals, one: Measure) =>
    money(one) ? <Amount credits={of[one]} /> : grouped(measure(of, one));
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const columns: ColumnDef<UsageRow>[] = [
    ...groups.map((group) => ({
      id: group,
      header: t(`page.usage.by.${group}`),
      // A person's name is the longest: the other names give way to it.
      cut:
        group === 'day' || group === 'hour'
          ? false
          : groups.includes('user') && group !== 'user'
            ? ('first' as const)
            : group === 'user'
              ? ('last' as const)
              : true,
      cell: ({ row }: { row: { original: UsageRow } }) =>
        group === 'day'
          ? dayWords(groupText(row.original, group), false, true)
          : groupText(row.original, group),
    })),
    ...[...firstMeasures, ...otherMeasures].map((one) => ({
      id: one,
      // A column of nothing but 0 is left out until it is chosen.
      hideable: true,
      offAtFirst: empty.includes(one),
      header: t(`page.usage.measure.${one}`),
      align: 'end' as const,
      cell: ({ row: { original } }: { row: { original: UsageRow } }) => written(original, one),
    })),
  ];
  // The rows of the table, with the same words.
  const save = (rows: UsageRow[]) =>
    download(
      `usage-${query.from}-${query.to}.csv`,
      csv([
        [
          ...groups.map((group) => t(`page.usage.by.${group}`)),
          ...measures.map((one) => t(`page.usage.measure.${one}`)),
        ],
        ...rows.map((row) => [
          ...groups.map((group) => groupText(row, group)),
          ...measures.map((one) => measure(row, one)),
        ]),
      ]),
    );

  return (
    <>
      <Narrow error={usage.error} />
      <PageState
        query={usage}
        isEmpty={(data) => data.totals.calls === 0 && data.behind_seconds === 0}
        empty={{ title: t('page.usage.empty'), text: t('page.usage.emptyText'), action: more }}
        what={t('page.usage.notRead')}
        waiting={<Coming />}
      >
        {(data) => {
          const others = otherMeasures.filter((one) => data.totals[one] !== 0);
          return (
            <div className="flex min-w-0 flex-col gap-4">
              <Behind seconds={data.behind_seconds} />
              <section aria-label={t('page.usage.totals')} className="flex min-w-0 flex-col gap-4">
                <NumberTiles>
                  {firstMeasures.map((one) => (
                    <NumberTile
                      key={one}
                      label={t(`page.usage.measure.${one}`)}
                      value={written(data.totals, one)}
                    />
                  ))}
                </NumberTiles>
                {others.length > 0 && (
                  <Card title={t('page.usage.more')}>
                    <dl className="flex min-w-0 flex-wrap gap-x-5 gap-y-2 text-body">
                      {others.map((one) => (
                        <div key={one}>
                          <dt className="text-small text-text-muted">
                            {t(`page.usage.measure.${one}`)}
                          </dt>
                          <dd className="tabular-nums">{written(data.totals, one)}</dd>
                        </div>
                      ))}
                    </dl>
                  </Card>
                )}
              </section>
              {groups.length > 0 && <Chart rows={data.rows} groups={groups} query={query} />}
              {groups.length > 0 && (
                <Card
                  title={t('page.usage.rows')}
                  actions={
                    <>
                      {/* The table puts its choice of columns here. */}
                      <span ref={setEnd} />
                      <Button onClick={() => save(data.rows)} disabled={data.rows.length === 0}>
                        {t('page.usage.export')}
                      </Button>
                    </>
                  }
                >
                  <DataTable
                    // What is 0 everywhere is another set for another question.
                    key={[...groups, ...empty].join()}
                    columns={columns}
                    rows={data.rows}
                    rowId={(row) => JSON.stringify(groups.map((group) => row[group]))}
                    chooserIn={end}
                    empty={{ title: t('page.usage.empty') }}
                    labels={{
                      table: title,
                      columns: t('page.traces.columns'),
                      ...partLabels(t),
                    }}
                  />
                </Card>
              )}
            </div>
          );
        }}
      </PageState>
    </>
  );
}

/** The numbers, the chart and the table, as they will stand. */
function Coming() {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Skeleton label={t('common.loading')} shape="cards" short />
      <Card title={t('page.usage.chart')}>
        <Skeleton label={null} shape="chart" />
      </Card>
      <Skeleton label={null} shape="table" />
    </div>
  );
}

/** A quiet line from one second on, a warning above 60, and its own words when it is not known. */
function Behind({ seconds }: { seconds: number | null }) {
  const { t } = useTranslation();
  if (seconds === 0) return null;
  const late = seconds === null || seconds > 60;
  return (
    <p role="status" className={`text-body ${late ? 'text-warning' : 'text-text-muted'}`}>
      {seconds === null
        ? t('page.usage.behindUnknown')
        : t(late ? 'page.usage.behindWarning' : 'page.usage.behind', { seconds })}
    </p>
  );
}

/** Credits over time, one part for each value of the first grouping that is not time. */
function Chart(props: { rows: UsageRow[]; groups: Group[]; query: UsageQuery }) {
  const { rows, groups, query } = props;
  const { t } = useTranslation();
  if (rows.length === 0) return null;
  const course = courseOf(
    rows,
    groups,
    { from: query.from!, to: query.to!, tz: query.tz!, now: new Date() },
    {
      whole: t('page.usage.measure.credits'),
      none: t('page.usage.noValue'),
      twice: (hour) => t('page.usage.twice', { hour }),
    },
  );
  if (course === 'no time') return null;
  if (course === 'too large')
    return (
      <Card title={t('page.usage.chart')}>
        <p className="text-body">{t('page.usage.noChart')}</p>
      </Card>
    );
  const year = query.from!.slice(0, 4) !== query.to!.slice(0, 4);
  const others = (count: number) => t('page.usage.others', { count });
  const named = gathered(course.series, course.data, others);
  return (
    <Card
      title={t('page.usage.chart')}
      actions={<ChartLegend kind="area" series={named.series} drawn={named.data} />}
    >
      <StackedBar
        bare
        title={t('page.usage.chart')}
        series={course.series}
        data={course.data.map((one) => ({
          ...one,
          id: one.label,
          label: dayWords(one.label, false, year),
        }))}
        format={(value) => dollars(Math.round(value), t('page.meter.tooLarge'))}
        formatAxis={dollarsShort}
        labels={{
          label: t(`page.usage.by.${course.unit}`),
          empty: t('page.usage.empty'),
          others,
        }}
      />
    </Card>
  );
}

function Calls({ tz, query }: { tz: string; query: Omit<UsageQuery, 'group_by'> }) {
  const { t, i18n } = useTranslation();
  const calls = useCalls(query);
  const rows = calls.data?.pages.flatMap((page) => page.rows) ?? [];
  const tooLarge = t('page.meter.tooLarge');
  const at = (text: string) => {
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) return text;
    return (
      <time dateTime={date.toISOString()} title={date.toUTCString()}>
        {date.toLocaleString(i18n.language, { timeZone: tz })}
      </time>
    );
  };
  const column = (
    id: string,
    header: string,
    cell: (one: UsageCall) => ReactNode,
  ): ColumnDef<UsageCall> => ({ id, header, cell: ({ row }) => cell(row.original) });
  const number: typeof column = (...of) => ({ ...column(...of), align: 'end' });
  const columns = [
    column('at', t('page.usage.at'), (one) => at(one.at)),
    // No link: a row holds no trace id, and the call id is one only when the caller sent none.
    column('call', t('page.usage.call'), (one) => one.call),
    column('user', t('page.usage.by.user'), (one) => one.user),
    column('key', t('page.usage.by.key'), (one) => one.key),
    column('name', t('page.usage.by.name'), (one) => one.name),
    column('model', t('page.usage.by.model'), (one) => one.model),
    column('provider', t('page.usage.by.provider'), (one) => one.provider),
    column('status', t('page.usage.by.status'), (one) => (
      <bdi>{one.error_code ? `${one.status} (${one.error_code})` : one.status}</bdi>
    )),
    number('input', t('page.usage.measure.input_token'), (one) => count(one.input_token, tooLarge)),
    number('output', t('page.usage.measure.output_token'), (one) =>
      count(one.output_token, tooLarge),
    ),
    number('credits', t('page.usage.measure.credits'), (one) => <Amount credits={one.credits} />),
  ];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Narrow error={calls.error} />
      <DataTable
        columns={columns}
        rows={rows}
        rowId={(one) => one.call}
        loading={calls.isFetching}
        {...(calls.error && { error: shown(i18n, calls.error) })}
        hasMore={calls.hasNextPage}
        onLoadMore={() => void calls.fetchNextPage()}
        onRetry={() => void calls.refetch()}
        empty={{ title: t('page.usage.noCalls') }}
        labels={{
          table: t('page.usage.calls'),
          loading: t('common.loading'),
          loadMore: t('common.loadMore'),
          ...partLabels(t),
          error: errorLabels(t),
        }}
      />
    </div>
  );
}
