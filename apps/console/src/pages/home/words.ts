// The words of an item and of a change.
import type { i18n, TFunction } from 'i18next';

import type { components } from '../../api/generated/odin';
import { data } from './items';
import { effectOf } from './steps';

type Alert = components['schemas']['Alert'];
type Event = components['schemas']['Event'];

/** Who is concerned and what happens to them; nothing for an alert whose family is not known here. */
export function titleOf(
  t: TFunction,
  alert: Alert,
  id: string | undefined,
  said: (id: string) => string,
): string | undefined {
  const family = effectOf(alert.key);
  if (family === 'ceilingReached' || family === 'ceilingWarn') {
    const window = data(alert, 'window');
    return t(`page.overview.title.${family}`, {
      who: id ? said(id) : t('page.overview.installation'),
      period: t(`page.overview.period.${window}`, { defaultValue: window }),
    });
  }
  const model = data(alert, 'model') || (family === 'model' ? id : '');
  const provider = data(alert, 'provider') || (family === 'provider' ? id : '');
  if (family === 'route' && model && provider) {
    return t('page.overview.title.route', { model: said(model), provider: said(provider) });
  }
  if (family === 'model' && model) return t('page.overview.title.model', { model: said(model) });
  if (family === 'provider' && provider) {
    return t('page.overview.title.provider', { provider: said(provider) });
  }
  return undefined;
}

/** What somebody did, else the subject itself. */
export function changeWords(
  words: i18n,
  t: TFunction,
  one: Event,
  said: (id: string) => string,
): string {
  const key = `page.overview.event.${one.type}`;
  if (!words.exists(key)) return one.type;
  return t(`page.overview.event.${one.type}`, {
    who: one.actor?.id ? said(one.actor.id) : t('page.overview.somebody'),
  });
}
