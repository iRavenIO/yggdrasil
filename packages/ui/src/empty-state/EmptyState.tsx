import type { ReactNode } from 'react';
import { wrap } from '../classes';
import { cn } from '../cn';

export interface EmptyStateProps {
  /** A sentence: what comes here. */
  title: string;
  text?: ReactNode;
  /** The one button that fills it. */
  action?: ReactNode;
}

/** Nothing is here yet, or nothing was found. */
export function EmptyState({ title, text, action }: EmptyStateProps) {
  return (
    <div className="flex min-h-(--height-list) min-w-0 flex-col items-start justify-center gap-4 p-4 text-body text-text">
      <div className="flex max-w-(--width-read) min-w-0 flex-col gap-1">
        <p className={cn('font-semibold', wrap)}>{title}</p>
        {text != null && <p className={cn('text-text-muted', wrap)}>{text}</p>}
      </div>
      {action}
    </div>
  );
}
