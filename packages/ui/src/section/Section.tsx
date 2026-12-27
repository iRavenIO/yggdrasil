import { say } from '../say';
import { useId, type ReactNode } from 'react';
import { cn } from '../cn';
import { Heading } from './Heading';
import { Loading } from './Loading';

export interface SectionProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  level?: 2 | 3;
  loading?: boolean;
  children?: ReactNode;
  className?: string;
  labels?: { loading?: string };
}

export function Section({
  level = 2,
  loading,
  children,
  className,
  labels,
  ...head
}: SectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn('flex min-w-0 flex-col gap-3', className)}>
      <Heading id={id} level={level} {...head} />
      {loading ? <Loading label={labels?.loading ?? say('Loading')} /> : children}
    </section>
  );
}
