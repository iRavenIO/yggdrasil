import { say } from '../say';
import { LinePath } from '@visx/shape';
import { useMemo } from 'react';
import { ChartFrame, ChartLegend, ChartTable, linesOf, plain } from '../chart/parts';
import type { ChartStateProps } from '../chart/parts';
import { drawable, known, Plot, shortNumber, type Drawing } from '../chart/plot';
import { dash, Marker, strokeClass, type ChartPoint, type Series } from '../chart/series';

export interface LineChartProps extends ChartStateProps {
  series: Series[];
  data: ChartPoint[];
}

export function LineChart(props: LineChartProps) {
  const { title, series, data, format = plain, labels } = props;
  const write = (value: number | null | undefined) =>
    known(value) ? format(value) : (labels?.none ?? say('No value'));
  const values = useMemo(
    () =>
      data.flatMap((point) =>
        series
          .map(({ key }) => point.values[key])
          .filter(known)
          .map(drawable),
      ),
    [series, data],
  );
  const draw = useMemo(
    () => (drawing: Drawing) =>
      series.map((one, index) => <Course key={one.key} {...{ one, index, data, drawing }} />),
    [series, data],
  );
  return (
    <ChartFrame {...props} empty={values.length === 0}>
      <Plot
        title={title}
        data={data}
        values={values}
        lines={linesOf(series, write)}
        bands={false}
        axis={props.formatAxis ?? props.format ?? shortNumber}
      >
        {draw}
      </Plot>
      <ChartLegend series={series} kind="line" />
      <ChartTable
        title={title}
        head={labels?.label ?? say('Label')}
        columns={series.map((one) => one.name)}
        rows={data.map((point) => ({
          label: point.label,
          cells: series.map((one) => write(point.values[one.key])),
        }))}
      />
    </ChartFrame>
  );
}

/** One line with its markers. It stops where a value is not known, and does not cross the gap. */
function Course(props: { one: Series; index: number; data: ChartPoint[]; drawing: Drawing }) {
  const { one, index, data, drawing } = props;
  const { middle, band, y } = drawing;
  const values = data.map((point) => point.values[one.key]);
  // Markers have room between them; one that stands alone between two gaps is always there.
  const every = Math.max(1, Math.ceil(16 / band));
  return (
    <g>
      <LinePath
        data-line
        data={values}
        defined={known}
        x={(_, at) => middle(at)}
        y={(value) => y(value ?? 0)}
        fill="none"
        strokeWidth={2}
        strokeDasharray={dash(index)}
        className={strokeClass(index, one.tone)}
      />
      {values.map(
        (value, at) =>
          known(value) &&
          (at % every === 0 || (!known(values[at - 1]) && !known(values[at + 1]))) && (
            <Marker key={at} index={index} tone={one.tone} x={middle(at)} y={y(value)} />
          ),
      )}
    </g>
  );
}
