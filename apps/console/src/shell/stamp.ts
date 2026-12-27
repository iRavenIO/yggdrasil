import { locale } from '../locale';
// A time in the words and the order of the reader's own computer.
import type { TFunction } from 'i18next';

export function stamp(t: TFunction, text: string, now = new Date()): string {
  const at = new Date(text);
  if (Number.isNaN(at.getTime())) return text;
  const time = new Intl.DateTimeFormat(locale(), { timeStyle: 'medium' }).format(at);
  if (at.toDateString() === now.toDateString()) return t('common.today', { time });
  return new Intl.DateTimeFormat(locale(), {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(at);
}

/** The clock alone for a time of today, without seconds; else the day with it. */
export function clock(text: string, now = new Date()): string {
  const at = new Date(text);
  if (Number.isNaN(at.getTime())) return text;
  const today = at.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat(locale(), {
    ...(!today && { dateStyle: 'medium' }),
    timeStyle: 'short',
  }).format(at);
}
