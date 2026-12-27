import type { i18n } from 'i18next';

import { ApiError } from './client';

/** A text field of the details of an error, or nothing. */
export function detail(details: unknown, name: string): string {
  if (typeof details !== 'object' || details === null) return '';
  const value: unknown = Object.entries(details).find(([key]) => key === name)?.[1];
  return typeof value === 'string' ? value : '';
}

/** The words of an error: ours for a known code, else the server's own message. */
export function errorText(
  words: i18n,
  error: { code: string; message: string; details?: unknown },
): string {
  // Some refusals say why in details.reason, which has words of its own.
  const reason = detail(error.details, 'reason');
  if (reason && words.exists(`errors.${reason}`)) return words.t(`errors.${reason}`);
  const key = `errors.${error.code}`;
  return words.exists(key) ? words.t(key) : error.message;
}

/** What ErrorState shows, whatever was thrown. */
export function shown(words: i18n, thrown: unknown) {
  const error = thrown instanceof ApiError ? thrown : new ApiError(0, 'internal', '');
  return { code: error.code, message: errorText(words, error), requestId: error.requestId };
}

/** The words around an error in ErrorState. */
export const errorLabels = (t: (key: string) => string) => ({
  title: t('common.errorTitle'),
  code: t('common.errorCode'),
  requestId: t('common.requestId'),
  copy: t('common.copyRequestId'),
  copied: t('common.copied'),
  copyFailed: t('common.copyFailed'),
  retry: t('common.retry'),
});
