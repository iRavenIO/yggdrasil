import { locale } from '../../locale';
// Four figures of the last hours, and the calls hour by hour. What somebody changed meanwhile has its
// number in the chart and its words in the card "What changed".
import { Card, ChartLegend, NumberTile, NumberTiles, StackedBar } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import type { components } from '../../api/generated/odin';
import { useNameOf } from '../../shell/useNameOf';
import { dollars, exact } from '../meter/amounts';
import { zone } from '../meter/days';
import { figuresOf, hoursOf, marksOf } from './figures';
import type { HourRow } from './figures';
import { changeWords } from './words';

const figures = ['calls', 'refused', 'failed', 'cost'] as const;

export function Trend(props: {
  rows: HourRow[];
  /** How many hours. */
  count: number;
  /** Nothing while it is read. The chart waits for it: the numbers of its marks stand above the bars and would push them down. */
  changes: components['schemas']['Event'][] | undefined;
}) {
  const { t, i18n } = useTranslation();
  const tz = zone();
  const now = new Date();
  const found = figuresOf(props.rows, tz, now, props.count);
  const tooLarge = t('page.meter.tooLarge');
  const hours = hoursOf(props.rows, tz, now, props.count);
  const shown = (name: (typeof figures)[number], value: number) =>
    name === 'cost'
      ? dollars(value, tooLarge)
      : exact(value)
        ? new Intl.NumberFormat(locale()).format(value)
        : tooLarge;
  const clock = (hour: string) => hour.slice(11);
  // The hour of the clock says enough, but not on a day that the clock goes forward or back.
  const clocks = hours.map(({ hour }) => clock(hour));
  const label = ({ hour, twice }: (typeof hours)[number]) => {
    const said = clocks.filter((one) => one === clock(hour)).length > 1 ? hour : clock(hour);
    return twice ? t('page.overview.twice', { hour: said }) : said;
  };
  const marks = marksOf(props.changes ?? [], tz, now, props.count);
  const nameOf = useNameOf(marks.map(({ one }) => one.actor?.id ?? ''));
  const series: { key: string; name: string; tone: 'quiet' | 'danger' }[] = [
    { key: 'calls', name: t('page.overview.figure.calls'), tone: 'quiet' },
    { key: 'refused', name: t('page.overview.figure.refused'), tone: 'danger' },
  ];
  const data = hours.map((place) => ({
    id: place.hour,
    label: label(place),
    values: { calls: place.calls, refused: place.refused },
  }));
  return (
    <>
      <NumberTiles>
        {figures.map((name) => {
          const [value, before] = found[name];
          return (
            <NumberTile
              key={name}
              label={t(`page.overview.figure.${name}`)}
              value={<bdi>{shown(name, value)}</bdi>}
              note={
                before === undefined
                  ? t('page.overview.noBefore')
                  : t('page.overview.before', { value: shown(name, before) })
              }
            />
          );
        })}
      </NumberTiles>
      <Card
        level={3}
        title={t('page.overview.chart')}
        actions={<ChartLegend plain kind="area" series={series} drawn={data} />}
      >
        <StackedBar
          bare
          title={t('page.overview.chart')}
          loading={props.changes === undefined}
          series={series}
          data={data}
          marks={marks.map(({ one, hour }) => ({
            at: hour,
            words: changeWords(i18n, t, one, nameOf.said),
          }))}
          labels={{
            loading: t('common.loading'),
            label: t('page.overview.hour'),
            marks: t('page.overview.marks'),
          }}
        />
      </Card>
    </>
  );
}
