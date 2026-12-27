import { say } from '../say';
import type { ReactNode } from 'react';
import { floating, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { ErrorState, type ErrorStateProps } from '../error-state/ErrorState';
import {
  dash,
  Marker,
  Patterns,
  strokeClass,
  usePatternId,
  type ChartPoint,
  type Series,
} from './series';
import { Skeleton } from '../skeleton/Skeleton';

export interface ChartStateProps {
  /** What the chart shows; the name of its picture and of its table. */
  title: string;
  loading?: boolean;
  error?: ErrorStateProps['error'];
  /** How a value is written, for money, shares and the like. */
  format?: (value: number) => string;
  /** How a value is written on the axis, where values are `step` apart: with the digits that needs. */
  formatAxis?: (value: number, step: number) => string;
  labels?: {
    /** The name of the list of marks. */
    marks?: string;
    loading?: string;
    empty?: string;
    /** The head of the first column of the table that stands for the chart. */
    label?: string;
    /** What stands for a value that is not known. */
    none?: string;
    error?: ErrorStateProps['labels'];
  };
}

/** A number in full. One close to zero keeps its first figures, and none is written as a row of zeros. */
export function plain(value: number): string {
  const size = Math.abs(value);
  return new Intl.NumberFormat(undefined, {
    ...(size > 0 && size < 1 && { maximumSignificantDigits: 4 }),
    ...(size > 0 && (size < 1e-6 || size >= 1e21) && { notation: 'scientific' }),
  }).format(value);
}

/** The states of every chart. What it draws is shown only when there is something to draw. */
export function ChartFrame({
  title,
  loading,
  error,
  labels,
  empty,
  children,
}: ChartStateProps & { empty: boolean; children: ReactNode }) {
  if (error) {
    return <ErrorState error={error} {...(labels?.error && { labels: labels.error })} />;
  }
  return (
    <figure aria-label={title} className="flex min-w-0 flex-col gap-2 text-body text-text">
      {loading ? (
        // As high as the plot, so that what is below does not move when the numbers come.
        <Skeleton
          shape="chart"
          className="min-h-(--height-list)"
          label={labels?.loading ?? say('Loading')}
        />
      ) : empty ? (
        <p className={mutedText}>{labels?.empty ?? say('No data')}</p>
      ) : (
        children
      )}
    </figure>
  );
}

/** The same numbers as a table, which a screen reader reaches. */
export function ChartTable({
  title,
  head,
  columns,
  rows,
}: {
  title: string;
  head: string;
  columns: string[];
  rows: { label: string; cells: string[] }[];
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{head}</th>
            {columns.map((column, at) => (
              <th key={at} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, at) => (
            <tr key={at}>
              <th scope="row">{row.label}</th>
              {row.cells.map((cell, column) => (
                <td key={column}>
                  <bdi>{cell}</bdi>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface TooltipLine {
  name: string;
  /** The value as it is written. */
  value: string;
}

/** The one tooltip of the charts: a place, its values, and what happened there. */
export function ChartTooltip({
  label,
  lines,
  notes = [],
}: {
  label: string;
  lines: TooltipLine[];
  notes?: string[];
}) {
  return (
    <div data-tooltip className={cn(floating, 'max-w-(--width-popover) px-3 py-1 text-small')}>
      <p className={`font-semibold ${wrap}`}>
        <bdi>{label}</bdi>
      </p>
      {lines.map(({ name, value }, at) => (
        <p key={at} className={wrap}>
          <bdi>{name}</bdi>: <bdi>{value}</bdi>
        </p>
      ))}
      {notes.map((note, at) => (
        <p key={at} className={`text-text-muted ${wrap}`}>
          <bdi>{note}</bdi>
        </p>
      ))}
    </div>
  );
}

/** The values of a place in words, in the order of the series. */
export const linesOf =
  (series: Series[], write: (value: number | null | undefined) => string) =>
  (point: ChartPoint): TooltipLine[] =>
    series.map(({ key, name }) => ({ name, value: write(point.values[key]) }));

/** The one legend of the charts: each name beside the same line or hatching as in the chart. */
export function ChartLegend({
  series,
  kind,
  drawn,
}: {
  series: Series[];
  kind: 'line' | 'area';
  /** The places of the chart: a series without a value in any of them is not named. */
  drawn?: ChartPoint[];
  /** No longer read: the legend has one look. */
  plain?: boolean;
}) {
  const id = usePatternId();
  const named = ({ key }: Series) => !drawn || drawn.some((point) => !!point.values[key]);
  return (
    <ul aria-hidden data-legend className="flex min-w-0 flex-wrap gap-2 text-small">
      {series.map((one, index) =>
        !named(one) ? null : (
          <li
            key={one.key}
            className="flex max-w-full min-w-0 items-center gap-2 px-1 text-text-muted"
          >
            {kind === 'line' ? (
              <svg viewBox="0 0 24 8" className="h-2 w-5 shrink-0">
                <path
                  d="M0 4H24"
                  fill="none"
                  strokeWidth="2"
                  strokeDasharray={dash(index)}
                  className={strokeClass(index, one.tone)}
                />
                <Marker index={index} tone={one.tone} x={12} y={4} />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" className="size-3 shrink-0 rounded-tick">
                <Patterns id={id} count={series.length} tones={series.map((one) => one.tone)} />
                <rect width="16" height="16" fill={`url(#${id}-${index})`} />
              </svg>
            )}
            <span className={wrap}>{one.name}</span>
          </li>
        ),
      )}
    </ul>
  );
}
