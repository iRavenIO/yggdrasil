import { say } from '../say';
import type { ReactNode } from 'react';
import { mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { Skeleton } from '../skeleton/Skeleton';

export interface NumberTileProps {
  label: string;
  /** Written out, with its unit. */
  value: ReactNode;
  /** What it is compared with: "2,041 a week ago". */
  note?: ReactNode;
  loading?: boolean;
  labels?: { loading?: string };
}

/** One number of a page. Several stand in NumberTiles. */
export function NumberTile({ label, value, note, loading, labels }: NumberTileProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-card border border-border bg-card p-4 text-text">
      <dt className={mutedText}>{label}</dt>
      <dd className="flex min-w-0 flex-col gap-1">
        {loading ? (
          <Skeleton count={2} label={labels?.loading ?? say('Loading')} />
        ) : (
          <>
            <span className={cn('font-display text-number font-bold', wrap)}>{value}</span>
            {note != null && <span className={mutedText}>{note}</span>}
          </>
        )}
      </dd>
    </div>
  );
}

/** The numbers of a page beside each other: four, and two on a narrow screen. */
export function NumberTiles({ children }: { children: ReactNode }) {
  return <dl className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">{children}</dl>;
}
