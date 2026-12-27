import { Check, Info, Minus, TriangleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Tone } from '../banner/tones';
import { wrap } from '../classes';
import { cn } from '../cn';

/** `off`: neither good nor bad, as what is switched off, ended or revoked. */
export type StateTone = Tone | 'off';

export interface StateProps {
  tone: StateTone;
  /** The word: "Answered", "Refused". It is never left out. */
  children: ReactNode;
  /** In place of the usual sign of the tone. */
  icon?: ReactNode;
}

const icons = { info: Info, success: Check, warning: TriangleAlert, danger: X, off: Minus };
const looks: Record<StateTone, string> = {
  info: 'bg-info-subtle text-info',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  danger: 'bg-danger-subtle text-danger',
  off: 'bg-quiet-hover text-text-muted',
};

/** How something is: always a sign and a word, never a colour alone. */
export function State({ tone, children, icon }: StateProps) {
  const Icon = icons[tone];
  return (
    <span
      data-tone={tone}
      className={cn(
        'inline-flex w-fit max-w-full items-center gap-2 rounded-badge border border-transparent px-2 py-(--space-half) text-small font-semibold contrast-more:border-current',
        looks[tone],
      )}
    >
      {icon ?? <Icon aria-hidden className="size-3 shrink-0" />}
      <span className={wrap}>{children}</span>
    </span>
  );
}
