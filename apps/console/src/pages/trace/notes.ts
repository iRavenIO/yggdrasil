// What a station of the path says of one call: what happened there, from the span and the titles of the
// rules and guards. Nothing where the class of the station says all there is.
import type { TFunction } from 'i18next';

import type { components } from '../../api/generated/huginn';
import type { Span } from '../../api/hooks/saga';
import { dollars } from '../meter/amounts';
import { foundBy, sideOf } from './path';
import type { Found, Stage, State, Station } from './path';

export interface Titles {
  rules: components['schemas']['Rule'][];
  guards: components['schemas']['Guard'][];
}

const done = (found: Found) =>
  found.verdict && found.verdict !== 'allow'
    ? 'refused'
    : found.verdict === 'allow'
      ? 'allowed'
      : found.action === 'mask'
        ? 'masked'
        : found.action === 'refuse'
          ? 'refused'
          : 'flagged';

export function noteOf(
  t: TFunction,
  span: Span,
  titles: Titles,
  at: { station: Station; state: State; reached: boolean },
): string | undefined {
  const { station, state, reached } = at;
  if (!reached) return t('page.trace.note.notReached');
  if (station === 'rule') {
    const rule = titles.rules.find((one) => one.id === span.rule);
    if (!span.rule) return state === 'idle' ? t('page.trace.note.noRule') : undefined;
    const then = rule?.then;
    const title = rule?.title ?? span.rule;
    if (then?.use_name) return t('page.trace.note.useName', { title, name: then.use_name });
    if (then?.use_policy) return t('page.trace.note.usePolicy', { title, policy: then.use_policy });
    return title;
  }
  if (station === 'question' || station === 'answer') {
    const side: Stage = station === 'question' ? 'input' : 'output';
    const here = foundBy(span).flatMap((found) => {
      const guard = titles.guards.find((one) => one.id === found.guard);
      if (sideOf(found, () => guard?.stage) !== side) return [];
      const title = guard?.title ?? found.guard;
      const words = t(`page.trace.note.guard.${done(found)}`, { title });
      return [found.detector ? `${words} (${found.detector})` : words];
    });
    return here.length ? here.join(', ') : t('page.trace.note.nothingFound');
  }
  if (station === 'ceiling') {
    const money = (credits: number) => dollars(credits, t('page.meter.tooLarge'));
    if (state === 'stopped' && span.ceiling) {
      // A kind or window of a newer version is shown as it is.
      const { kind, window } = span.ceiling;
      return t('page.trace.note.ceiling', {
        kind: t(`page.ceilings.kind.${kind}`, { defaultValue: kind }),
        per: t(`page.trace.note.per.${window}`, { defaultValue: window }),
      });
    }
    if (state !== 'passed') return undefined;
    const cost = money(span.credits);
    if (!span.held_credits) return t('page.trace.note.counted', { cost });
    return t('page.trace.note.held', { held: money(span.held_credits), cost });
  }
  if (!span.model || state === 'stopped') return undefined;
  return t('page.trace.note.answered', { model: span.model, count: span.tries?.length || 1 });
}
