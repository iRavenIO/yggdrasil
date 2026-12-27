import { useId } from 'react';

export interface Series {
  key: string;
  name: string;
  /** The first colour, or the red of what was refused, in place of the next colour. */
  tone?: 'quiet' | 'danger';
}

/** One place on the axis, with the value of each series by its key. */
export interface ChartPoint {
  /** Tells places of one name apart, as the same hour of two days. Else the label does. */
  id?: string;
  label: string;
  /** A value that is null or absent is not known. It is not drawn, and not said to be 0. */
  values: Record<string, number | null>;
}

/** One value with its name: a place of a sparkline. */
export interface ChartValue {
  label: string;
  value: number | null;
}

// The strongest colour first. The red is of what failed or was refused: only the tone "danger" gives it.
// Each series differs by its colour and also by its dashes, its marker and its hatching, so that
// none is told apart by colour alone. The class names are written whole for the build to find them.
const fills = ['fill-data-1', 'fill-data-2', 'fill-data-3', 'fill-data-4'];
const strokes = ['stroke-data-1', 'stroke-data-2', 'stroke-data-3', 'stroke-data-4'];
const dashes = ['0', '6 3', '2 3', '8 3 2 3', '12 4', '4 2', '1 2', '10 3 2 3 2 3'];
const markers = [
  'M4 1a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z',
  'M1 1H7V7H1Z',
  'M4 0L8 7H0Z',
  'M4 0L8 4L4 8L0 4Z',
  'M0 1H8L4 8Z',
  'M3 0H5V3H8V5H5V8H3V5H0V3H3Z',
  'M1 0L4 3L7 0L8 1L5 4L8 7L7 8L4 5L1 8L0 7L3 4L0 1Z',
  'M0 3H8V5H0Z',
];
// Lines over a tile of 8 by 8. A colour is flat; the lines are the second sign of what was refused or
// failed, and of a series that has the colour of an earlier one.
const hatches = [
  '',
  'M0 8L8 0',
  'M0 0L8 8',
  'M0 4H8',
  'M4 0V8',
  'M0 8L8 0M0 0L8 8',
  'M0 4H8M4 0V8',
  'M3 3h2v2h-2Z',
];

const tones = { quiet: 'fill-data-1', danger: 'fill-danger' };
const lineTones = { quiet: 'stroke-data-1', danger: 'stroke-danger' };

const at = <T,>(list: T[], index: number) => list[index % list.length]!;
// Four colours and eight dashes. After eight series the dashes move on by one, so that 32 look different;
// a chart with more than four is better split.

export const fillClass = (index: number, tone?: Series['tone']) =>
  tone ? tones[tone] : at(fills, index);
export const strokeClass = (index: number, tone?: Series['tone']) =>
  tone ? lineTones[tone] : at(strokes, index);
export const dash = (index: number) => at(dashes, index + Math.floor(index / dashes.length));

/** The marker of a series, drawn around a point. */
export function Marker(props: { index: number; tone?: Series['tone']; x: number; y: number }) {
  const { index, tone, x, y } = props;
  return (
    <path
      data-marker={index % markers.length}
      d={at(markers, index)}
      transform={`translate(${x - 4} ${y - 4})`}
      className={fillClass(index, tone)}
    />
  );
}

/** A name for the patterns of one chart, which holds nothing that an address would change. */
export function usePatternId() {
  return `p${useId().replaceAll(/[^\w-]/g, '')}`;
}

export function Patterns({
  id,
  count,
  tones: toned = [],
}: {
  id: string;
  count: number;
  /** The tone of each series that has one, by its place. */
  tones?: Series['tone'][];
}) {
  return (
    <defs>
      {Array.from({ length: count }, (_, index) => {
        const hatch =
          toned[index] === 'danger' ? 1 : Math.floor(index / fills.length) % hatches.length;
        return (
          <pattern
            key={index}
            id={`${id}-${index}`}
            data-hatch={hatch}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <rect width="8" height="8" className={fillClass(index, toned[index])} />
            <path d={hatches[hatch]!} fill="none" strokeWidth="1.5" className="stroke-background" />
          </pattern>
        );
      })}
    </defs>
  );
}
