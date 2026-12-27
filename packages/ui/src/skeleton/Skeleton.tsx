import { say } from '../say';
import { useFrame } from '../card/in-card';
import { cn } from '../cn';

export type SkeletonShape = 'lines' | 'table' | 'cards' | 'chart';

export interface SkeletonProps {
  /** Said to a screen reader, and shown where nothing moves. Null where the page says it once for all. */
  label?: string | null;
  /** What will stand here. */
  shape?: SkeletonShape;
  /** How many lines, rows or cards. */
  count?: number;
  /** Of the shape `cards`: without the third line, for numbers that are compared with nothing. */
  short?: boolean;
  className?: string;
}

const phoneCard = 'max-md:rounded-card max-md:border max-md:border-border max-md:bg-card';
const tableCard = 'md:rounded-card md:border md:border-border md:bg-card';

const bar = 'rounded-badge bg-border';

const shapes: Record<SkeletonShape, { frame: string; one: string; count: number }> = {
  lines: { frame: 'flex flex-col gap-2', one: `h-3 last:w-1/2 ${bar}`, count: 3 },
  table: {
    frame: 'flex flex-col max-md:gap-2 md:divide-y md:divide-border',
    // On a phone a row is a card: a title and a line. There are six.
    one: 'flex flex-col justify-center gap-3 max-md:p-3 max-md:nth-[n+7]:hidden md:h-row md:px-4',
    count: 9,
  },
  cards: {
    frame: 'grid grid-cols-2 gap-3 lg:grid-cols-4',
    one: 'flex flex-col gap-1 rounded-card border border-border bg-card p-4',
    count: 4,
  },
  chart: {
    frame: 'flex h-(--height-list) items-end gap-1 border-b border-line-control',
    one: 'h-1/3 flex-1 rounded-t-badge bg-border odd:h-1/2',
    count: 12,
  },
};

// Where nothing moves the word is read in the place of the first bar, so that it moves nothing either.
const wordAt: Record<SkeletonShape, string> = {
  lines: 'motion-reduce:top-0',
  table: 'motion-reduce:top-3 max-md:motion-reduce:start-3 md:motion-reduce:start-4',
  cards: 'motion-reduce:top-4 motion-reduce:start-4',
  chart: 'motion-reduce:top-0',
};

const hidesFirst: Record<SkeletonShape, string> = {
  lines: 'motion-reduce:[&>:first-child]:invisible',
  table: 'motion-reduce:[&>:first-child>:first-child]:invisible',
  cards: 'motion-reduce:[&>:first-child>:first-child]:invisible',
  chart: '',
};

/** A bar in a line of text: the card is as high as the one that comes. */
const line = (size: string, width: string) => (
  <div className={cn('relative', size)}>
    &nbsp;
    <div className={cn('absolute inset-y-1 start-0', width, bar)} />
  </div>
);

/**
 * The shape of what comes. It is seen after 400 ms, so that what is quick does not flicker; a screen
 * reader hears the word at once. With Reduce Motion the word is seen.
 */
export function Skeleton({
  label = say('Loading'),
  shape = 'lines',
  count = shapes[shape].count,
  short = false,
  className,
}: SkeletonProps) {
  const { frame, one } = shapes[shape];
  const card = useFrame() !== '';
  return (
    <div
      {...(label !== null && { role: 'status' })}
      className={cn('relative min-w-0 animate-wait', className)}
    >
      {label !== null && (
        <span
          className={cn(
            'sr-only text-small text-text-muted motion-reduce:not-sr-only motion-reduce:absolute!',
            wordAt[shape],
          )}
        >
          {label}
        </span>
      )}
      <div
        aria-hidden
        data-skeleton={shape}
        className={cn(
          frame,
          shape === 'table' && card && tableCard,
          label !== null && hidesFirst[shape],
        )}
      >
        {Array.from({ length: count }, (_, at) => (
          <div key={at} className={cn(one, shape === 'table' && card && phoneCard)}>
            {shape === 'table' && (
              <>
                <div className={cn('h-4 md:h-3', at % 2 ? 'w-2/3' : 'w-1/2', bar)} />
                <div className={cn('h-4 w-1/3 md:hidden', bar)} />
              </>
            )}
            {shape === 'cards' && (
              <>
                {line('text-small', 'w-1/2')}
                {line('font-display text-number', 'w-2/3')}
                {!short && line('text-small', 'w-1/2')}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
