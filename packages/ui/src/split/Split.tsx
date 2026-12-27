import { say } from '../say';
import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface SplitProps {
  children: ReactNode;
  aside: ReactNode;
  /** The side of the narrow pane. */
  side?: 'start' | 'end';
  className?: string;
  labels?: { aside?: string };
}

/** A wide pane and a narrow one. They stand one above the other when the screen is narrow. */
export function Split({ children, aside, side = 'end', className, labels }: SplitProps) {
  const narrow = (
    <aside
      aria-label={labels?.aside ?? say('Details')}
      className="min-w-0 grow basis-(--width-sidebar)"
    >
      {aside}
    </aside>
  );
  return (
    <div className={cn('flex min-w-0 flex-wrap items-start gap-5', className)}>
      {side === 'start' && narrow}
      <div className="min-w-0 grow-999 basis-(--width-main)">{children}</div>
      {side === 'end' && narrow}
    </div>
  );
}
