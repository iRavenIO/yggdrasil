import { say } from '../say';
import { useMemo } from 'react';
import { ChartFrame, ChartLegend, ChartTable, linesOf, plain } from './parts';
import type { ChartStateProps } from './parts';
import { drawable, heightsOf, known, Plot, shortNumber, type Drawing } from './plot';
import { Patterns, usePatternId, type ChartPoint, type Series } from './series';

export interface BarsProps extends ChartStateProps {
  series: Series[];
  data: ChartPoint[];
  /** Where something happened, with words for it: the id of the place, or its label when it has none. */
  marks?: { at: string; words: string }[];
  /** The page itself says the words of the marks and names the series; only the picture and its table are drawn. */
  bare?: boolean;
  labels?: ChartStateProps['labels'] & {
    /** The name of the series that a stack adds up when there are more than eight. */
    others?: (count: number) => string;
  };
}

const most = 4;

/** The largest series of a stack, and the sum of the others as one more. A series with a tone stays. */
export function gathered(series: Series[], data: ChartPoint[], name: (count: number) => string) {
  if (series.length <= most) return { series, data };
  const sums = new Map(
    series.map(({ key, tone }) => [
      key,
      tone
        ? Infinity
        : data.reduce((sum, { values }) => sum + Math.abs(drawable(values[key] || 0)), 0),
    ]),
  );
  const kept = new Set(
    [...series]
      .sort((a, b) =>
        sums.get(a.key)! === sums.get(b.key)! ? 0 : sums.get(b.key)! - sums.get(a.key)!,
      )
      .slice(0, most - 1)
      .map(({ key }) => key),
  );
  const rest = series.filter(({ key }) => !kept.has(key));
  // A key that no series has.
  const others = `${series.map(({ key }) => key).join()}+`;
  return {
    series: [
      ...series.filter(({ key }) => kept.has(key)),
      { key: others, name: name(rest.length) },
    ],
    data: data.map((point) => {
      const values = rest.map(({ key }) => point.values[key]).filter(known);
      const sum = values.length ? values.reduce((all, value) => all + value, 0) : null;
      return { ...point, values: { ...point.values, [others]: sum } };
    }),
  };
}

const none: NonNullable<BarsProps['marks']> = [];

/** Bars beside each other, or one on the other. */
export function Bars({ stacked, ...props }: BarsProps & { stacked: boolean }) {
  const { title, marks = none, bare = false, format = plain, labels } = props;
  const id = usePatternId();
  const write = (value: number | null | undefined) =>
    known(value) ? format(value) : (labels?.none ?? say('No value'));
  const others = (
    labels?.others ?? ((count: number) => say('{{number}} others', { number: count }))
  )(props.series.length - most + 1);
  const { series, data } = useMemo(
    () =>
      stacked
        ? gathered(props.series, props.data, () => others)
        : { series: props.series, data: props.data },
    [stacked, props.series, props.data, others],
  );
  const values = useMemo(
    () =>
      data.flatMap((point) => {
        const here = series
          .map(({ key }) => point.values[key])
          .filter(known)
          .map(drawable);
        if (!stacked) return here;
        const sum = (part: number[]) => drawable(part.reduce((all, value) => all + value, 0));
        return here.length
          ? [sum(here.filter((value) => value > 0)), sum(here.filter((value) => value < 0))]
          : [];
      }),
    [series, data, stacked],
  );
  const placed = useMemo(
    () =>
      marks.map(({ at, words }) => ({
        at: data.findIndex((p) => (p.id ?? p.label) === at),
        words,
      })),
    [marks, data],
  );
  const drawnMarks = useMemo(
    () =>
      placed.flatMap((mark, index) => {
        if (mark.at < 0) return [];
        // The line ends on its bar and does not cross it.
        const here = series
          .map(({ key }) => data[mark.at]!.values[key])
          .filter(known)
          .map((value) => Math.max(0, drawable(value)));
        const to = stacked ? here.reduce((all, value) => all + value, 0) : Math.max(0, ...here);
        return [{ ...mark, number: index + 1, to }];
      }),
    [placed, series, data, stacked],
  );
  const draw = useMemo(
    () => (drawing: Drawing) => (
      <>
        <Patterns id={id} count={series.length} tones={series.map((one) => one.tone)} />
        {data.map((point, at) => (
          <Place key={at} {...{ id, series, point, at, stacked, drawing }} />
        ))}
      </>
    ),
    [id, series, data, stacked],
  );
  return (
    <ChartFrame {...props} empty={values.length === 0}>
      {!bare && marks.length > 0 && (
        <ol aria-label={labels?.marks ?? say('Marks')} className="flex flex-col gap-1 text-small">
          {marks.map((mark, index) => (
            <li key={index} className="flex min-w-0 gap-2">
              <span className="shrink-0 font-semibold">{index + 1}</span>
              <span className="min-w-0 wrap-anywhere text-text-muted">
                <bdi>{data[placed[index]!.at]?.label ?? mark.at}</bdi> <bdi>{mark.words}</bdi>
              </span>
            </li>
          ))}
        </ol>
      )}
      {!bare && (
        <div className="flex justify-end">
          <ChartLegend series={series} kind="area" />
        </div>
      )}
      <Plot
        title={title}
        data={data}
        values={values}
        lines={linesOf(series, write)}
        marks={drawnMarks}
        bands
        axis={props.formatAxis ?? props.format ?? shortNumber}
      >
        {draw}
      </Plot>
      <ChartTable
        title={title}
        head={labels?.label ?? say('Label')}
        columns={props.series.map((one) => one.name)}
        rows={props.data.map((point) => ({
          label: point.label,
          cells: props.series.map((one) => write(point.values[one.key])),
        }))}
      />
    </ChartFrame>
  );
}

/** The bars of one place. */
function Place(props: {
  id: string;
  series: Series[];
  point: ChartPoint;
  at: number;
  stacked: boolean;
  drawing: Drawing;
}) {
  const { id, series, point, at, stacked, drawing } = props;
  const { left, band, y } = drawing;
  const zero = y(0);
  const size = (value: number) => Math.abs(y(value) - zero);
  const values = series.map(({ key }) => {
    const value = point.values[key];
    return known(value) ? value : 0;
  });
  const wide = stacked ? band : band / series.length;
  // What is above zero stands on it, what is below hangs from it, each side for itself.
  const side = (sign: number) =>
    heightsOf(
      values.map((value) => (value * sign > 0 ? value : 0)),
      size,
    );
  const [above, below] = stacked ? [side(1), side(-1)] : [[], []];
  let [up, down] = [zero, zero];
  // Only what stands at the top is round, and only there.
  const last = values.findLastIndex((value) => value > 0);
  return values.map((value, index) => {
    if (value === 0) return null;
    const height = stacked ? (value > 0 ? above : below)[index]! : heightsOf([value], size)[0]!;
    let top = value > 0 ? zero - height : zero;
    if (stacked) {
      top = value > 0 ? (up -= height) : down;
      if (value < 0) down += height;
    }
    return (
      <rect
        key={index}
        data-bar
        x={left(at) + (stacked ? 0 : index * wide)}
        y={top}
        width={wide}
        height={height}
        className={
          value > 0 && (!stacked || index === last) ? '[clip-path:var(--shape-bar)]' : undefined
        }
        {...(stacked && { stroke: 'var(--ground)', strokeWidth: 1 })}
        fill={`url(#${id}-${index})`}
      />
    );
  });
}
