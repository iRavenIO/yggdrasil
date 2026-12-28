import { State } from '@iraven/odin-ui';
import { CircleAlert, Clock, Minus, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { errorText } from '../../api/errors';
import { ApiError } from '../../api/client';
import { isExpired } from '../models/wholeCall';

/** "24 Dec 2026": the day stands before the month in every date of the console. */
export const dayOf = (date: Date, language: string) =>
  date.toLocaleDateString(language === 'en' ? 'en-GB' : language, { dateStyle: 'medium' });

/** A time in the member's time zone, with UTC on hover. */
export function When({ at }: { at: string | null | undefined }) {
  const { t, i18n } = useTranslation();
  const date = new Date(at ?? '');
  if (Number.isNaN(date.getTime())) return <span className="text-text-3">{t('common.never')}</span>;
  return (
    <time
      className="whitespace-nowrap tabular-nums"
      dateTime={date.toISOString()}
      title={date.toUTCString()}
    >
      {dayOf(date, i18n.language)}
    </time>
  );
}

/** Why a write failed, with the code and the request id. */
export function Failure({ error }: { error: unknown }) {
  const { t, i18n } = useTranslation();
  if (!error) return null;
  const thrown = error instanceof ApiError ? error : new ApiError(0, 'internal', '');
  return (
    <p role="alert" className="flex min-w-0 gap-2 text-body text-danger">
      <CircleAlert aria-hidden className="mt-px size-4 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        {t(thrown.requestId ? 'common.failedText' : 'common.failedTextNoId', {
          message: errorText(i18n, thrown),
          code: thrown.code,
          requestId: thrown.requestId,
        })}
      </span>
    </p>
  );
}

/** A state that is neither good nor bad: switched off, ended. A sign and a word, as the others. */
export function Quiet({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <span className="inline-flex w-fit max-w-full items-center gap-2 rounded-badge border border-transparent bg-quiet-hover px-2 py-(--space-half) text-small font-semibold text-text-muted contrast-more:border-current">
      {icon ?? <Minus aria-hidden className="size-3 shrink-0" />}
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </span>
  );
}

export function OnOff({ on }: { on: boolean }) {
  const { t } = useTranslation();
  return on ? <State tone="success">{t('common.on')}</State> : <Quiet>{t('common.off')}</Quiet>;
}

/** What the record of a key says: it was revoked, its last day is over, or it works. */
export const keyOver = (key: { revoked_at?: string | null; expires_at?: string | null }) =>
  key.revoked_at ? 'revoked' : isExpired(key.expires_at, Date.now()) ? 'expired' : undefined;

export function KeyState({ of }: { of: Parameters<typeof keyOver>[0] }) {
  const { t } = useTranslation();
  const over = keyOver(of);
  if (!over) return <State tone="success">{t('page.keys.active')}</State>;
  return (
    <Quiet {...(over === 'expired' && { icon: <Clock aria-hidden className="size-3 shrink-0" /> })}>
      {t(`page.keys.${over}`)}
    </Quiet>
  );
}

/** One sentence that asks for care, inside a form or a result. */
export function Caution({ children, role }: { children: ReactNode; role?: 'alert' }) {
  return (
    <div
      role={role}
      className="flex min-w-0 gap-2 rounded-row bg-warning-subtle p-3 text-body text-text"
    >
      <TriangleAlert aria-hidden className="mt-px size-4 shrink-0 text-warning" />
      <p className="min-w-0 wrap-anywhere">{children}</p>
    </div>
  );
}

/** What is known of one thing: a quiet name over each value, in columns where there is room. */
export function Facts({
  of,
  single = false,
}: {
  of: [string, ReactNode][];
  /** One column, or two in a dialog. */
  single?: boolean | 'pairs';
}) {
  const columns =
    single === 'pairs' ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2 wide:grid-cols-3';
  return (
    <dl className={`grid min-w-0 gap-4 text-body ${single === true ? 'grid-cols-1' : columns}`}>
      {of.map(([name, value]) => (
        <div key={name} className="flex min-w-0 flex-col gap-1">
          <dt className="text-small text-text-muted">{name}</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** For a page with a table: its first column, the name, takes the room that the others leave. */
export const wideName = 'md:[&_tbody_td:first-child]:w-2/5';

/** What one can do with a row, in its last column. On a card of the phone it is the last line. */
export function RowEnd({ none = false, children }: { none?: boolean; children?: ReactNode }) {
  return <span data-row-end={none ? 'none' : 'some'}>{children}</span>;
}
/** For what holds a table with RowEnd. A row with nothing to do has no line for it on the phone. */
export const rowEnds =
  'max-md:[&_tbody_td:has([data-row-end])]:order-last max-md:[&_tbody_td:has([data-row-end])]:basis-full max-md:[&_tbody_td:has([data-row-end=none])]:hidden';
