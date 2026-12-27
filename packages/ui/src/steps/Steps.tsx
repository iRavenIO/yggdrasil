import { say } from '../say';
import { Check, X } from 'lucide-react';
import { chosen, wrap } from '../classes';
import { cn } from '../cn';
import { Loading } from '../section/Loading';

export interface Step {
  id: string;
  label: string;
  description?: string;
  /** Said when the steps are not done in their order. Else every step before the present one is. */
  done?: boolean;
}

export interface StepsProps {
  steps: Step[];
  /** The id of the present step. */
  current: string;
  /** The present step failed. */
  failed?: boolean;
  loading?: boolean;
  labels?: {
    list?: string;
    done?: string;
    current?: string;
    todo?: string;
    failed?: string;
    loading?: string;
    position?: (step: number, of: number, label: string) => string;
  };
}

export function Steps({ steps, current, failed = false, loading, labels }: StepsProps) {
  if (loading) return <Loading label={labels?.loading ?? say('Loading')} />;
  const at = steps.findIndex((step) => step.id === current);
  const words = {
    done: labels?.done ?? say('Done'),
    current: labels?.current ?? say('Present step'),
    todo: labels?.todo ?? say('Not started'),
    failed: labels?.failed ?? say('Failed'),
  };
  const present = steps[at];
  return (
    <div className="min-w-0 text-text">
      {/* Tells the new step when the installer moves on. */}
      <p role="status" className="sr-only">
        {present &&
          (labels?.position?.(at + 1, steps.length, present.label) ??
            say('Step {{step}} of {{all}}: {{name}}', {
              step: at + 1,
              all: steps.length,
              name: present.label,
            }))}
      </p>
      <ol aria-label={labels?.list ?? say('Steps')} className="flex min-w-0 flex-col gap-1">
        {steps.map((step, index) => {
          const done = step.done ?? index < at;
          const state = index === at ? (failed ? 'failed' : 'current') : done ? 'done' : 'todo';
          return (
            <li
              key={step.id}
              aria-current={index === at ? 'step' : undefined}
              className={cn(
                'flex min-h-control min-w-0 items-center gap-3 rounded-(--radius-tabs) px-3 py-1',
                state === 'current' && chosen,
                state === 'failed' && 'bg-danger-subtle text-text',
                (state === 'done' || state === 'todo') && 'text-text-muted',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border text-small',
                  state === 'current' && 'border-current',
                  state === 'done' && 'border-line-control bg-chosen text-primary-on-surface',
                  state === 'failed' && 'border-danger text-danger',
                  state === 'todo' && 'border-line-control',
                )}
              >
                {state === 'done' ? (
                  <Check strokeWidth={3} className="size-3" />
                ) : state === 'failed' ? (
                  <X className="size-4" />
                ) : (
                  index + 1
                )}
              </span>
              <span className={cn('grow text-body', wrap)}>
                <span className={index === at ? 'font-semibold' : undefined}>{step.label}</span>
                <span className="sr-only">, {words[state]}</span>
                {step.description !== undefined && (
                  <span className={cn('block text-small font-regular', wrap)}>
                    {step.description}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
