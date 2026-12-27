import type { ReactNode } from 'react';
import { wrap } from '../classes';
import { cn } from '../cn';

export interface HeadingProps {
  id: string;
  level: 1 | 2 | 3;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** The title of a card is as large as its text, whatever its level. */
  small?: boolean;
  /** Whose it is, beside the title: the name of one call. */
  of?: string | undefined;
}

const sizes = {
  1: 'font-display text-page font-bold',
  2: 'font-display text-dialog font-bold',
  3: 'text-body font-semibold',
};

/** The head of a page, a section and a card: a title, what it is, and what can be done. */
export function Heading({ id, level, title, description, actions, small, of }: HeadingProps) {
  const Title = `h${level}` as const;
  return (
    <div
      className={cn(
        'flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-4',
        small && description == null ? 'items-center' : 'items-start',
      )}
    >
      <div className="min-w-0">
        <Title id={id} className={cn(sizes[small ? 3 : level], wrap)}>
          {title}
          {of !== undefined && (
            <>
              {' '}
              <bdi className="ms-1 font-regular text-text-muted">{of}</bdi>
            </>
          )}
        </Title>
        {description != null && (
          <p className={cn('text-body text-text-muted', wrap, 'max-w-(--width-read)')}>
            {description}
          </p>
        )}
      </div>
      {actions != null && <div className="flex min-w-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
