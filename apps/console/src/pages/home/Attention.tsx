// The things that need attention, in one card: how it is, who and what, its effect and since when, and
// the one next step.
import { buttonClass, Notice, NoticeList, State } from '@iraven/odin-ui';
import type { Tone } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useCeilings } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { alertWords } from '../../shell/alert-words';
import { clock } from '../../shell/stamp';
import { useNameOf } from '../../shell/useNameOf';
import { dollars } from '../meter/amounts';
import { data } from './items';
import type { Item } from './items';
import { effectOf, stepsOf } from './steps';
import { titleOf } from './words';

/** What an alert that is not known here is, by its weight. */
const weights: Record<Item['alert']['severity'], Tone> = {
  critical: 'danger',
  warning: 'warning',
  info: 'info',
};
/** Red where calls fail or are refused now, yellow where they still go through. */
const effects: Record<NonNullable<ReturnType<typeof effectOf>>, Tone> = {
  ceilingReached: 'danger',
  ceilingWarn: 'warning',
  route: 'warning',
  model: 'danger',
  provider: 'danger',
  price: 'warning',
};

export function Attention({ items }: { items: Item[] }) {
  const { t, i18n } = useTranslation();
  const member = useMember();
  // The ceiling of a "reached" alert is found by whom its key names and its window.
  const reached = items.some((item) => effectOf(item.alert.key) === 'ceilingReached');
  const ceilings = useCeilings(reached && member.can('huginn.ceilings.write'));
  const raiseOf = (alert: Item['alert']) => {
    const last = alert.key.slice(alert.key.lastIndexOf('.') + 1);
    const subject = last === 'reached' ? '' : last;
    return ceilings.data?.find(
      (one) => one.subject_id === subject && one.window === data(alert, 'window'),
    )?.id;
  };
  const said = items.map((item) => alertWords(i18n, item.alert.key));
  const nameOf = useNameOf(
    said
      .flatMap((one) => (one.id ? [one.id] : []))
      .concat(items.flatMap((item) => ['model', 'provider'].map((k) => data(item.alert, k)))),
  );
  const money = (item: Item, key: string) =>
    dollars(Number(data(item.alert, key)), t('page.meter.tooLarge'));

  return (
    <NoticeList label={t('page.overview.alerts')}>
      {items.map((item, at) => {
        const { alert } = item;
        const { text, id } = said[at]!;
        const effect = effectOf(alert.key);
        const title = titleOf(t, alert, id, nameOf.said);
        // One step in a line. The next one is a tab of the page that this one opens.
        const step = stepsOf(alert.key, raiseOf(alert)).find((one) => member.can(one.permission));
        return (
          <Notice
            key={alert.id}
            level={3}
            state={
              <State tone={effect ? effects[effect] : weights[alert.severity]}>
                {t(`page.overview.state.${effect ?? alert.severity}`)}
              </State>
            }
            title={title ?? text}
            text={
              <>
                {effect && (
                  <>
                    {/* An element of its own: the numbers are one sentence. */}
                    <span>
                      {t(`page.overview.effect.${effect}`, {
                        used: money(item, 'amount_credits'),
                        limit: money(item, 'limit_credits'),
                      })}
                    </span>{' '}
                  </>
                )}
                {t('page.overview.since', { when: clock(item.since) })}
                {!title && id && <> {t('page.overview.concerns', { names: nameOf.said(id) })}</>}
                {item.joined.length > 0 && (
                  <> {t('page.overview.follows', { count: item.joined.length })}</>
                )}
              </>
            }
            action={
              step && (
                <Link
                  to={step.to}
                  className={`${buttonClass(at === 0 ? 'primary' : 'secondary')} shrink-0`}
                  {...(at === 0 && { 'data-main': '' })}
                >
                  {t(`page.overview.step.${step.label}`)}
                </Link>
              )
            }
          />
        );
      })}
    </NoticeList>
  );
}
