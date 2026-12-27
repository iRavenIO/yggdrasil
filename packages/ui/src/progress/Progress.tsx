import { say } from '../say';
import { Progress as Radix } from 'radix-ui';
import { useId } from 'react';
import { errorText, mutedText, wrap } from '../classes';
import { cn } from '../cn';

export interface ProgressProps {
  label: string;
  /** Null or absent while the end is not known. */
  value?: number | null;
  max?: number;
  /** Why it stopped. */
  error?: string;
  labels?: { value?: (percent: number) => string; unknown?: string };
}

export function Progress({ label, value = null, max = 100, error, labels }: ProgressProps) {
  const id = useId();
  const known = value === null || !(max > 0) ? null : Math.min(Math.max(value, 0), max);
  const percent = known === null ? null : Math.floor((known / max) * 100);
  const text =
    percent === null
      ? (labels?.unknown ?? say('In progress'))
      : (labels?.value?.(percent) ?? `${percent}%`);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-wrap justify-between gap-2 text-body">
        <span id={id} className={cn('text-text', wrap)}>
          {label}
        </span>
        <span className={mutedText}>
          <bdi>{text}</bdi>
        </span>
      </div>
      <Radix.Root
        value={known}
        max={max > 0 ? max : 100}
        getValueLabel={() => text}
        aria-labelledby={id}
        className="h-2 w-full overflow-hidden rounded-full bg-quiet-hover contrast-more:border contrast-more:border-line-control"
      >
        {percent !== null && (
          <Radix.Indicator
            className={cn(
              'block h-full transition-all duration-normal',
              error === undefined ? 'bg-primary-on-surface' : 'bg-danger',
            )}
            style={{ inlineSize: `${percent}%` }}
          />
        )}
      </Radix.Root>
      {error !== undefined && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
