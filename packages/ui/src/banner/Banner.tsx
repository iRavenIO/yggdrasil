import { say } from '../say';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { wrap } from '../classes';
import { cn } from '../cn';
import { IconButton } from '../icon-button/IconButton';
import { tones, type Tone } from './tones';

export interface BannerProps {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  actions?: ReactNode;
  onDismiss?: () => void;
  labels?: { tone?: string; dismiss?: string };
}

const icons = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert };

/** A message that stays. A danger is told at once; the others when the reader is free. */
export function Banner({
  tone = 'info',
  title,
  children,
  actions,
  onDismiss,
  labels,
}: BannerProps) {
  const Icon = icons[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className="flex min-w-0 items-center gap-2 rounded-card border border-border bg-card px-4 py-3 text-body text-text"
    >
      <Icon aria-hidden className={cn('size-4 shrink-0', tones[tone].text)} />
      <div className="flex min-w-0 grow flex-wrap items-center gap-3">
        <div className={cn('flex-1 basis-(--width-sidebar)', wrap)}>
          <span className="sr-only">{labels?.tone ?? tones[tone].word()}: </span>
          {title !== undefined && <p className="font-semibold">{title}</p>}
          {children}
        </div>
        {actions}
      </div>
      {onDismiss && (
        <IconButton
          label={labels?.dismiss ?? say('Dismiss')}
          icon={<X aria-hidden className="size-4" />}
          onClick={onDismiss}
        />
      )}
    </div>
  );
}
