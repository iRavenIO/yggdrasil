import { locale } from '../../locale';
// What the three pages share.
import type { i18n, TFunction } from 'i18next';

import { ApiError } from '../../api/client';
import { detail, shown } from '../../api/errors';
import { traceId } from '../../api/hooks/saga';
import { stamp } from '../../shell/stamp';
import { isOffline, offlineError } from '../../shell/states';

/** The page of a trace or a session, when its id can stand in a path. */
export const pathOf = (list: 'traces' | 'sessions', id: string) =>
  traceId(id) ? `/${list}/${encodeURIComponent(id)}` : undefined;

/** The error of a list. The service refuses a range longer than what it keeps, by the field "from". */
export function listError(words: i18n, thrown: unknown) {
  const error = shown(words, thrown);
  const field = thrown instanceof ApiError ? detail(thrown.details, 'field') : '';
  return error.code === 'invalid_request' && field === 'from'
    ? { ...error, message: words.t('page.traces.tooLong') }
    : error;
}

/** A time of the service in the words of the browser; what cannot be read is shown as it came. */
export const when = (t: TFunction, text: string) => stamp(t, text);

/** The same for a list: of today only the clock, with its seconds. */
export function moment(text: string, now = new Date()) {
  const at = new Date(text);
  if (Number.isNaN(at.getTime())) return text;
  return new Intl.DateTimeFormat(locale(), {
    ...(at.toDateString() !== now.toDateString() && { dateStyle: 'medium' }),
    timeStyle: 'medium',
  }).format(at);
}

/** What a table shows while a list is read, when it cannot be read, and when there is no network. */
export function tableState(
  words: i18n,
  list: { isFetching: boolean; error: unknown; fetchStatus: string; data: unknown },
) {
  const error = isOffline(list)
    ? offlineError(words.t)
    : list.error
      ? listError(words, list.error)
      : undefined;
  return { loading: list.isFetching, ...(error && { error }) };
}
