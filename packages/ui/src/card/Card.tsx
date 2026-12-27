import { say } from '../say';
import { useId, type ReactNode } from 'react';
import { cn } from '../cn';
import { Heading } from '../section/Heading';
import { Loading } from '../section/Loading';
import { InCard } from './in-card';

export interface CardProps {
  title?: string;
  /** Whose it is, beside the title: the name of one call. */
  of?: string | undefined;
  description?: ReactNode;
  actions?: ReactNode;
  level?: 2 | 3;
  footer?: ReactNode;
  loading?: boolean;
  children?: ReactNode;
  className?: string;
  labels?: { loading?: string };
}

/** A framed part of a page. With a title it is a region of that name. */
export function Card({
  title,
  of,
  description,
  actions,
  level = 2,
  footer,
  loading,
  children,
  className,
  labels,
}: CardProps) {
  const id = useId();
  const Element = title === undefined ? 'div' : 'section';
  return (
    <Element
      aria-labelledby={title === undefined ? undefined : id}
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-card border border-border bg-card p-4 [--ground:var(--color-card)] text-text',
        className,
      )}
    >
      {title !== undefined && (
        <Heading
          id={id}
          level={level}
          small
          title={title}
          of={of}
          description={description}
          actions={actions}
        />
      )}
      <InCard value={true}>
        {loading ? <Loading label={labels?.loading ?? say('Loading')} /> : children}
      </InCard>
      {footer != null && <div className="flex flex-wrap gap-2">{footer}</div>}
    </Element>
  );
}
