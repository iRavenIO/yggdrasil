// Why Muninn refused, in words for each reason that its handlers give (api/SOURCES). A reason that is
// not known here has the words of its code.
import { ErrorState } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../api/client';
import { detail, errorLabels, shown } from '../../api/errors';

export const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : '');

/** A number of the details of an error, or nothing. */
export function count(error: unknown, name: string): number | undefined {
  const details = error instanceof ApiError ? error.details : undefined;
  if (typeof details !== 'object' || details === null) return undefined;
  const value: unknown = Object.entries(details).find(([key]) => key === name)?.[1];
  return typeof value === 'number' && value >= 0 ? value : undefined;
}

/** The groups that a refusal names. */
export function groupsOf(error: unknown): string[] {
  const details = error instanceof ApiError ? error.details : undefined;
  if (typeof details !== 'object' || details === null) return [];
  const value: unknown = Object.entries(details).find(([key]) => key === 'groups')?.[1];
  return Array.isArray(value) ? value.filter((one) => typeof one === 'string') : [];
}

/**
 * The answers after which nothing of a space may stay on the page: the look is not allowed any more,
 * or the space is gone, which the server does not keep apart.
 */
export const closes = (error: unknown) =>
  ['consent_needed', 'content_closed', 'space_not_found', 'forbidden'].includes(codeOf(error));

/** A time to wait, rounded up, in the largest unit that fits. */
export function wait(seconds: number, language: string): string {
  const [size, unit] =
    seconds >= 7200 ? [3600, 'hour'] : seconds >= 120 ? [60, 'minute'] : [1, 'second'];
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: String(unit),
    unitDisplay: 'long',
  }).format(Math.ceil(seconds / Number(size)));
}

export function useWhy() {
  const { t, i18n } = useTranslation();
  /** `of` says what was asked, where one code means two things. */
  return (thrown: unknown, of = '') => {
    const error = shown(i18n, thrown);
    const details = thrown instanceof ApiError ? thrown.details : undefined;
    const reason = detail(details, 'reason') || detail(details, 'store');
    const retry = count(thrown, 'retry_after');
    const key = [of && `${of}.${error.code}`, reason && `${error.code}.${reason}`, error.code].find(
      // A code with reasons of its own holds words only for those.
      (one) => one && i18n.exists(`page.data.why.${one}`, { returnObjects: false }),
    );
    if (retry !== undefined && error.code === 'rate_limited') {
      error.message = t('page.data.why.wait', { wait: wait(retry, i18n.language) });
    } else if (key) error.message = t(`page.data.why.${key}`);
    return error;
  };
}

/** The refusal, with a way to ask again where that can help. */
export function Refused({
  error,
  of = '',
  onRetry,
  retrying = false,
}: {
  error: unknown;
  of?: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const { t } = useTranslation();
  const why = useWhy();
  if (!error) return null;
  return (
    <ErrorState
      error={why(error, of)}
      {...(onRetry && { onRetry, retrying })}
      labels={errorLabels(t)}
    />
  );
}
