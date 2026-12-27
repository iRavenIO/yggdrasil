import type { ReactNode } from 'react';
import { mutedText, wrap } from '../classes';
import { cn } from '../cn';

export interface NoticeProps {
  /** A State: the sign and the word. */
  state?: ReactNode;
  /** A sentence: what is the matter. */
  title: string;
  /** Makes the sentence a heading, for a list that a person goes through with a screen reader. */
  level?: 2 | 3;
  /** In the weight of the text, where the badge says enough. */
  plain?: boolean;
  /** What it does, since when. */
  text?: ReactNode;
  /** One button. */
  action?: ReactNode;
}

/** The things that need attention, in one card with a line between them. */
export function NoticeList({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="flex min-w-0 flex-col divide-y divide-border rounded-card border border-border bg-card px-4 text-body text-text"
    >
      {children}
    </ul>
  );
}

/** One sentence with one button at its right. It stands in a NoticeList. */
export function Notice({ state, title, level, plain = false, text, action }: NoticeProps) {
  const Title = level ? (`h${level}` as const) : 'p';
  return (
    <li className="flex min-w-0 flex-col items-start gap-3 py-3 md:flex-row md:items-center">
      {state != null && state !== false && (
        <div className="max-w-full md:w-(--width-state) md:shrink-0">{state}</div>
      )}
      <div className={cn('grow', wrap)}>
        <Title className={plain ? undefined : 'font-semibold'}>{title}</Title>
        {text != null && <p className={mutedText}>{text}</p>}
      </div>
      {action}
    </li>
  );
}
