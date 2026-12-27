import { scaleBand, scaleLinear } from '@visx/scale';
import { useCallback, useMemo, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { focusRing } from '../classes';
import { cn } from '../cn';
import { ChartTooltip, plain, type TooltipLine } from './parts';
import type { ChartPoint } from './series';

/** The height of the plot, which is that of --height-list, and of one line of mark numbers. */
const tall = 240;
const line = 16;
/** A little more than the widest figure of the smallest text, so that a name never runs into another. */
const letter = 7.5;
/** The least height of a bar that is not zero: a single refused call is seen beside a million. */
const least = 2;
// Numbers outside these cannot be divided into steps. They are drawn at the edge and written in full.
const largest = 1e300;
const smallest = 1e-300;

/** A value that can be drawn: null and what is not a number are not known, which is not zero. */
export const known = (value: number | null | undefined): value is number =>
  typeof value === 'number' && !Number.isNaN(value);

export const drawable = (value: number) => Math.max(-largest, Math.min(largest, value));

/** A number in the space of an axis. */
export function shortNumber(value: number): string {
  const size = Math.abs(value);
  if (size < 1e6) return plain(value);
  return new Intl.NumberFormat(undefined, {
    notation: size < 1e15 ? 'compact' : 'scientific',
    maximumSignificantDigits: 4,
  }).format(value);
}

/**
 * The heights of values that stand on each other. One that is not zero is high enough to be seen, and
 * what that takes is taken from the highest, so that the whole keeps its height.
 */
export function heightsOf(values: number[], size: (value: number) => number): number[] {
  const exact = values.map((value) => (value === 0 ? 0 : size(value)));
  const seen = exact.map((height, at) => (values[at] === 0 ? 0 : Math.max(least, height)));
  const added = seen.reduce((sum, height, at) => sum + height - exact[at]!, 0);
  const top = seen.indexOf(Math.max(...seen));
  if (top >= 0 && seen[top]! > 0) seen[top] = Math.max(least, seen[top]! - added);
  return seen;
}

/** The width of an element, also after it changes. Where nothing is laid out, the width given. */
export function useWidth(before: number) {
  const [width, setWidth] = useState(before);
  // Read before the first paint, so a chart is not drawn at one width and then at another.
  const ref = useCallback((box: HTMLElement | null) => {
    if (!box) return;
    const read = () => box.clientWidth > 0 && setWidth(box.clientWidth);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return [width, ref] as const;
}

/** How a value is written on an axis whose values are `step` apart. */
export type AxisFormat = (value: number, step: number) => string;

function ticksOf(lowest: number, highest: number, whole: boolean, write: AxisFormat) {
  const y = scaleLinear<number>({ domain: [lowest, highest], range: [0, 1], nice: 4 });
  const places = y.ticks(4).filter((tick) => !whole || Number.isInteger(tick));
  const step = places.length > 1 ? places[1]! - places[0]! : 1;
  const written = places.map((value) => ({ value, words: write(value, step) }));
  // A figure that a format writes twice is wrong for one of the two, so only zero may keep it.
  const ticks = written.filter(
    ({ value, words }) =>
      value === 0 || written.filter((other) => other.words === words).length === 1,
  );
  return { domain: y.domain() as [number, number], ticks };
}

/**
 * The places whose names are written, each with the middle of its name. A name at an end is moved into
 * the picture, and one that would then touch the name before it is left out.
 */
function namesOf(names: string[], every: number, width: number, middle: (at: number) => number) {
  const shown: { at: number; name: string; x: number }[] = [];
  let taken = -Infinity;
  for (let at = 0; at < names.length; at += every) {
    const name = names[at]!;
    const half = (name.length * letter) / 2;
    const x = Math.min(Math.max(middle(at), half), Math.max(half, width - half));
    if (x - half < taken + 8) continue;
    shown.push({ at, name, x });
    taken = x + half;
  }
  return shown;
}

/** The line of each mark: numbers that would touch do not share one. */
function rowsOf(places: number[]): number[] {
  const rows: number[] = [];
  for (const [index, place] of places.entries()) {
    const taken = rows.filter((_, other) => index > other && Math.abs(places[other]! - place) < 20);
    let row = 0;
    while (taken.includes(row)) row += 1;
    rows.push(row);
  }
  return rows;
}

const unmarked: NonNullable<PlotProps['marks']> = [];

export interface Drawing {
  /** The left edge of a place, and the width of every place. */
  left: (at: number) => number;
  middle: (at: number) => number;
  band: number;
  y: (value: number) => number;
}

export interface PlotProps {
  title: string;
  data: ChartPoint[];
  /** Every value the axis has to hold. */
  values: number[];
  /** What is said of a place: the name and the written value of each series. */
  lines: (point: ChartPoint) => TooltipLine[];
  /** `to` is the value on which the line of a mark ends; else it goes down to the axis. */
  marks?: { at: number; number: number; words: string; to?: number }[];
  /** Whether a place is a band that a bar fills, or a point on a line. */
  bands: boolean;
  axis: AxisFormat;
  children: (drawing: Drawing) => ReactNode;
}

/** The axes, and what is drawn between them. Time runs from left to right, also in a page that does not. */
export function Plot({
  title,
  data,
  values,
  lines,
  marks = unmarked,
  bands,
  axis,
  children,
}: PlotProps) {
  const [width, ref] = useWidth(480);
  const drawn = useMemo(() => {
    const lowest = values.reduce((least, value) => Math.min(least, value), 0);
    const highest = values.reduce((most, value) => Math.max(most, value), 0);
    const { domain, ticks } = ticksOf(
      lowest > -smallest ? 0 : lowest,
      highest < smallest ? (lowest > -smallest ? (highest > 0 ? smallest : 1) : 0) : highest,
      values.every(Number.isInteger),
      axis,
    );
    // A short figure of wide letters, as $4K, needs a little more than its count: 4 beside the gap of 8.
    const start = Math.max(...ticks.map(({ words }) => words.length)) * letter + 12;
    const end = Math.max(start + 1, width - 12);
    const wide = (end - start) / data.length;
    const x = scaleBand<number>({
      domain: data.map((_, at) => at),
      range: [start, end],
      paddingInner: bands && wide >= 4 ? 0.2 : 0,
      paddingOuter: bands && wide >= 4 ? 0.1 : 0,
    });
    const band = x.bandwidth();
    const left = (at: number) => x(at) ?? start;
    const middle = (at: number) => left(at) + band / 2;
    const rows = rowsOf(marks.map((mark) => middle(mark.at)));
    const top = 8 + (Math.max(-1, ...rows) + 1) * line;
    const bottom = tall - 24;
    const y = scaleLinear<number>({ domain, range: [bottom, top] });

    // The names of the places: as many as stand beside each other, each whole where the width allows it.
    const fits = Math.max(1, Math.floor((width - 8) / letter));
    const names = data.map(({ label }) =>
      label.length > fits ? `${label.slice(0, fits - 1)}…` : label,
    );
    const longest = names.reduce((most, name) => Math.max(most, name.length), 0) * letter;
    const every = Math.ceil((longest + 12) / wide);
    const picture = (
      <svg
        data-chart
        aria-hidden
        width={width}
        height={tall}
        className="absolute top-0 left-0 max-w-full overflow-hidden text-small"
      >
        {ticks.map(({ value, words }) => (
          <g key={value}>
            <line
              x1={start}
              x2={end}
              y1={y(value)}
              y2={y(value)}
              className={value === 0 ? 'stroke-line-control' : 'stroke-border'}
            />
            <text
              data-tick="y"
              x={start - 8}
              y={y(value)}
              dy="0.32em"
              textAnchor="end"
              className="fill-text-muted"
            >
              {words}
            </text>
          </g>
        ))}
        {namesOf(names, every, width, middle).map(({ at, name, x: place }) => (
          <text
            key={at}
            data-tick="x"
            x={place}
            y={tall - 6}
            textAnchor="middle"
            className="fill-text-muted"
          >
            {name}
          </text>
        ))}
        {children({ left, middle, band, y: (value) => y(drawable(value)) })}
        {marks.map((mark, index) => (
          <g key={index}>
            <line
              x1={middle(mark.at)}
              x2={middle(mark.at)}
              y1={top - 2}
              y2={mark.to === undefined ? bottom : y(drawable(mark.to))}
              className="stroke-text"
            />
            <text
              data-mark
              x={middle(mark.at)}
              // On a line above the bars, one higher than a mark that is close to it.
              y={top - 6 - rows[index]! * line}
              textAnchor="middle"
              className="fill-text font-semibold"
            >
              {mark.number}
            </text>
          </g>
        ))}
      </svg>
    );
    return { picture, start, end, top, bottom, left, band };
  }, [width, data, values, marks, bands, axis, children]);

  return (
    <div ref={ref} className="relative h-(--height-list) min-w-0">
      <Reader title={title} data={data} lines={lines} marks={marks} width={width} {...drawn} />
    </div>
  );
}

/**
 * The part of a chart that the keyboard, the pointer and a screen reader use. It is a slider over the
 * places: that role is the one whose value is said by itself each time an arrow moves it.
 */
function Reader(
  props: Pick<PlotProps, 'title' | 'data' | 'lines'> & {
    marks: { at: number; words: string }[];
    width: number;
    picture: ReactNode;
    start: number;
    end: number;
    top: number;
    bottom: number;
    left: (at: number) => number;
    band: number;
  },
) {
  const { title, data, lines, marks, width, picture, start, end, top, bottom, left, band } = props;
  const [chosen, setChosen] = useState(0);
  const [open, setOpen] = useState(false);
  const last = data.length - 1;
  const at = Math.min(chosen, last);
  const point = data[at]!;
  const said = lines(point);
  const notes = marks.filter((mark) => mark.at === at).map((mark) => mark.words);
  const middle = left(at) + band / 2;

  const go = (to: number) => {
    setChosen(Math.max(0, Math.min(last, to)));
    setOpen(true);
  };
  const press = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const page = Math.max(1, Math.round(data.length / 10));
    // Time runs from left to right in every language, so right is always the later one.
    const to = {
      ArrowRight: at + 1,
      ArrowUp: at + 1,
      ArrowLeft: at - 1,
      ArrowDown: at - 1,
      PageUp: at + page,
      PageDown: at - page,
      Home: 0,
      End: last,
    }[event.key];
    if (event.key === 'Escape') setOpen(false);
    if (to === undefined) return;
    event.preventDefault();
    go(to);
  };
  const follow = (event: PointerEvent<HTMLElement>) => {
    const from = event.currentTarget.getBoundingClientRect().left + start;
    go(Math.floor(((event.clientX - from) / (end - start)) * data.length));
  };
  // The hint stands on the side with more room, and is never wider than that side.
  const after = middle < width / 2;
  const room = after ? width - middle : middle;

  return (
    <>
      <div
        role="slider"
        tabIndex={0}
        aria-label={title}
        aria-valuemin={1}
        aria-valuemax={data.length}
        aria-valuenow={at + 1}
        aria-valuetext={`${point.label}: ${[
          ...said.map(({ name, value }) => `${name} ${value}`),
          ...notes,
        ].join('; ')}`}
        // Left to right, or the figures of the axes are turned round.
        dir="ltr"
        className={cn('absolute inset-0 touch-pan-y rounded-badge', focusRing)}
        onKeyDown={press}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onPointerDown={follow}
        onPointerMove={follow}
        onPointerLeave={(event) => {
          if (document.activeElement !== event.currentTarget) setOpen(false);
        }}
      >
        {picture}
        {open && (
          <div
            aria-hidden
            data-place
            className="pointer-events-none absolute border border-text"
            style={{
              left: middle - Math.max(band, 1) / 2,
              top,
              width: Math.max(band, 1),
              height: bottom - top,
            }}
          />
        )}
      </div>
      {open && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 z-10"
          style={{
            maxWidth: Math.max(0, room - 8),
            ...(after ? { left: middle + 8 } : { right: width - middle + 8 }),
          }}
        >
          <ChartTooltip label={point.label} lines={said} notes={notes} />
        </div>
      )}
    </>
  );
}
