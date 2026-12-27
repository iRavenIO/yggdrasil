import { locale } from '../locale';
// How long something took, in the unit a person reads: milliseconds under a second, else seconds.
import type { TFunction } from 'i18next';

export function duration(t: TFunction, ms: number): string {
  const whole = Math.round(ms);
  return whole < 1000
    ? t('common.ms', { value: whole })
    : t('common.seconds', {
        value: new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(whole / 1000),
      });
}

/** For a column: always seconds with one decimal, so that the digits stand under each other. */
export function seconds(t: TFunction, ms: number): string {
  const value = new Intl.NumberFormat(locale(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  // What was measured is never written as nothing.
  if (ms > 0 && ms < 50) return t('common.seconds', { value: `<${value.format(0.1)}` });
  return t('common.seconds', { value: value.format(ms / 1000) });
}
