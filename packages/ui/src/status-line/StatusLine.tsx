import { say } from '../say';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { tones, type Tone } from '../banner/tones';
import { focusRing, wrap } from '../classes';
import { cn } from '../cn';
import { Popover } from '../popover/Popover';

export interface StatusItem {
  id: string;
  tone: Tone;
  text: string;
  /** One link. */
  action?: ReactNode;
}

export interface StatusLineProps {
  items: StatusItem[];
  labels?: {
    /** Names what opens with all of them. */
    all?: string;
    more?: (count: number) => string;
    tones?: Partial<Record<Tone, string>>;
  };
}

const icons = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert };
const weight: Tone[] = ['danger', 'warning', 'info', 'success'];

/**
 * What holds for the whole installation, in one line above the page: the heaviest of them. A press on
 * its words opens all of them in full. A screen reader is told each of them.
 */
export function StatusLine({ items, labels }: StatusLineProps) {
  const [first, ...rest] = [...items].sort(
    (a, b) => weight.indexOf(a.tone) - weight.indexOf(b.tone),
  );
  if (!first) return null;
  const word = (tone: Tone) => labels?.tones?.[tone] ?? tones[tone].word();
  const role = (tone: Tone) => (tone === 'danger' ? 'alert' : 'status');
  const icon = (tone: Tone) => {
    const Icon = icons[tone];
    return <Icon aria-hidden className={cn('size-4 shrink-0', tones[tone].text)} />;
  };
  return (
    <div className="flex min-w-0 items-center gap-4 text-small text-text">
      <div role={role(first.tone)} className="flex min-w-0 grow items-center gap-2">
        {icon(first.tone)}
        <span className="sr-only">{word(first.tone)}: </span>
        <Popover
          wide
          label={labels?.all ?? say('All messages')}
          trigger={
            <button
              type="button"
              title={first.text}
              className={cn(
                'flex min-h-6 min-w-0 cursor-pointer items-center gap-2 rounded-badge text-start hover:underline',
                focusRing,
              )}
            >
              <span data-whole className="truncate">
                {first.text}
              </span>
              {rest.length > 0 && (
                <span className="shrink-0 font-semibold">
                  {labels?.more?.(rest.length) ??
                    say('and {{number}} more', { number: rest.length })}
                </span>
              )}
            </button>
          }
        >
          <ul className="flex min-w-0 flex-col divide-y divide-border">
            {[first, ...rest].map((one) => (
              <li key={one.id} className="flex min-w-0 gap-2 py-3 first:pt-0 last:pb-0">
                {icon(one.tone)}
                <div className={cn('flex flex-col items-start gap-1', wrap)}>
                  <p>{one.text}</p>
                  {one.action}
                </div>
              </li>
            ))}
          </ul>
        </Popover>
        {first.action && <div className="ms-auto shrink-0 ps-2">{first.action}</div>}
      </div>
      {rest.map((one) => (
        <p key={one.id} role={role(one.tone)} className="sr-only">
          {word(one.tone)}: {one.text}
        </p>
      ))}
    </div>
  );
}
