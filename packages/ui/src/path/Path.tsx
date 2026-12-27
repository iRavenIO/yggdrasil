import { Pencil, TriangleAlert, X } from 'lucide-react';
import { cn } from '../cn';

export type PathState = 'passed' | 'changed' | 'retried' | 'stopped' | 'idle' | 'unreached';

export interface PathStation {
  id: string;
  label: string;
  state: PathState;
  /** The state in words: "passed", "stopped here". */
  words: string;
  /** A line under the station, on the large path only. */
  note?: string;
}

export interface PathProps {
  stations: PathStation[];
  /** What the path is of. */
  label: string;
  size?: 'small' | 'large';
}

const tone: Record<PathState, string> = {
  passed: 'text-text-3',
  changed: 'text-text-3',
  retried: 'text-warning',
  stopped: 'text-danger',
  idle: 'text-text-3',
  unreached: 'text-line-control',
};

// One family: a circle for what a call passed, and the sign of a state where something happened. The
// shape says it without the colour: a full circle for what the call passed, also where there was nothing
// to do; a ring for what it never came to; a pencil, a triangle and a cross.
const full = <circle cx="8" cy="8" r="6" fill="currentColor" />;
const circles = {
  passed: full,
  idle: full,
  unreached: <circle cx="8" cy="8" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" />,
};

const Mark = ({ state, className }: { state: PathState; className: string }) => {
  const look = cn('shrink-0', tone[state], className);
  if (state === 'stopped') return <X aria-hidden strokeWidth={3} className={look} />;
  if (state === 'changed') return <Pencil aria-hidden className={look} />;
  if (state === 'retried') return <TriangleAlert aria-hidden className={look} />;
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={look}>
      {circles[state]}
    </svg>
  );
};

/** The five stations every call passes, as one line. */
export function Path({ stations, label, size = 'small' }: PathProps) {
  if (size === 'small') {
    const said = stations.map((one) => `${one.label}: ${one.words}.`).join(' ');
    return (
      <span role="img" aria-label={`${label}. ${said}`} className="inline-flex items-center gap-1">
        {stations.map((one) => (
          <Mark key={one.id} state={one.state} className="size-3" />
        ))}
      </span>
    );
  }
  return (
    <ol aria-label={label} className="flex min-w-0 flex-col gap-3 md:flex-row md:gap-0">
      {stations.map((one) => (
        <li
          key={one.id}
          className="relative flex min-w-0 flex-1 items-start gap-2 md:flex-col md:gap-1 md:pe-4 md:last:pe-0"
        >
          <span className="flex w-full max-w-fit items-center md:max-w-none">
            <Mark state={one.state} className="size-4" />
            <span aria-hidden className="ms-2 hidden h-px grow bg-border md:block" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-semibold wrap-anywhere">{one.label}</span>
            {/* Where something happened its word is seen; else the note alone is enough. */}
            <span
              className={cn(
                'text-small wrap-anywhere',
                one.state === 'stopped' || one.state === 'retried'
                  ? cn('font-semibold', tone[one.state])
                  : one.note
                    ? 'sr-only'
                    : 'text-text-muted',
              )}
            >
              {one.words}
            </span>
            {one.note && (
              <span className="text-small text-text-muted wrap-anywhere">{one.note}</span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
