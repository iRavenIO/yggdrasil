// The fullest ceilings, what changed, and the steps of the first hour.
import { buttonClass, Card, Link as TextLink, State } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { components } from '../../api/generated/odin';
import { startPage } from '../../api/products';
import { useMember } from '../../auth/useMember';
import { leastRole } from '../../permissions';
import { stamp } from '../../shell/stamp';
import { useNameOf } from '../../shell/useNameOf';
import { UseBar } from '../meter/UseBar';
import type { useFullest } from './queries';
import { changeWords } from './words';

export function Ceilings({ list }: { list: NonNullable<ReturnType<typeof useFullest>['data']> }) {
  const { t } = useTranslation();
  const nameOf = useNameOf(list.map((one) => one.ceiling.subject_id));
  if (list.length === 0) return <p>{t('page.overview.noCeilings')}</p>;
  return (
    <ul className="flex min-w-0 flex-col divide-y divide-border">
      {list.map(({ ceiling, cell }) => {
        const who = ceiling.subject_id
          ? nameOf.said(ceiling.subject_id)
          : t('page.overview.installation');
        return (
          <li key={ceiling.id} className="flex min-w-0 flex-col gap-1 py-2 first:pt-0 last:pb-0">
            <p className="flex min-w-0 flex-wrap gap-x-3">
              <TextLink asChild>
                <Link to="/ceilings" className="wrap-anywhere">
                  {who}
                </Link>
              </TextLink>
              <span className="text-small text-text-muted">
                {t(`page.ceilings.window.${ceiling.window}`, { defaultValue: ceiling.window })}
              </span>
            </p>
            <UseBar wide cell={cell} warn={ceiling.warn_percent} label={who} />
          </li>
        );
      })}
    </ul>
  );
}

/** @param marks The ids that have a number in the chart, the first one has 1. */
export function Changes(props: { events: components['schemas']['Event'][]; marks: string[] }) {
  const { events, marks } = props;
  const { t, i18n } = useTranslation();
  const nameOf = useNameOf(events.slice(0, 5).map((one) => one.actor?.id ?? ''));
  if (events.length === 0) return <p>{t('page.overview.noChanges')}</p>;
  return (
    <ul className="flex min-w-0 flex-col divide-y divide-border">
      {events.slice(0, 5).map((one) => (
        <li key={one.id} className="flex min-w-0 gap-3 py-2 first:pt-0 last:pb-0">
          {marks.length > 0 && (
            <span className="w-3 shrink-0 font-semibold">
              {marks.includes(one.id) && (
                <>
                  <span aria-hidden>{marks.indexOf(one.id) + 1}</span>
                  <span className="sr-only">
                    {t('page.overview.inChart', { number: marks.indexOf(one.id) + 1 })}
                  </span>
                </>
              )}
            </span>
          )}
          <div className="min-w-0">
            <bdi className="wrap-anywhere">{changeWords(i18n, t, one, nameOf.said)}</bdi>
            <p className="text-small text-text-muted wrap-anywhere">{stamp(t, one.at)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export const first = [
  { id: 'provider', to: '/providers', permission: 'huginn.providers.write' },
  { id: 'name', to: '/names', permission: 'huginn.names.write' },
  { id: 'key', to: '/start', permission: 'heimdall.keys.write' },
  { id: 'call', to: '/start', permission: 'huginn.usage.read' },
] as const;

/** Before the first call there are no figures, only the next step. */
export function FirstHour(props: {
  done: Record<string, boolean>;
  /** Its button is the main one of the page. */
  main: boolean;
}) {
  const { done, main } = props;
  const { t } = useTranslation();
  const member = useMember();
  const next = first.find((step) => !done[step.id]);
  return (
    <Card title={t('page.overview.first.title')} description={t('page.overview.first.then')}>
      <ol className="flex list-decimal flex-col gap-2 ps-5">
        {first.map((step) => (
          <li key={step.id}>
            <span className="flex min-w-0 flex-wrap items-center gap-3">
              <span className={step === next ? 'font-semibold' : undefined}>
                {t(`page.overview.first.${step.id}`)}
              </span>
              {done[step.id] && <State tone="success">{t('page.overview.first.done')}</State>}
            </span>
          </li>
        ))}
      </ol>
      {next && member.can(next.permission) && (
        <Link
          // The steps to the page of the first call are drawn only with Huginn.
          to={next.to === '/start' ? (startPage(member.isOn) ?? '/') : next.to}
          className={`${buttonClass(main ? 'primary' : 'secondary')} self-start`}
          {...(main && { 'data-main': '' })}
        >
          {t(`page.overview.first.go_${next.id}`)}
        </Link>
      )}
      {next && !member.can(next.permission) && (
        <p>
          {t('page.overview.first.who', {
            role: t(`common.role.${leastRole([next.permission])}`),
          })}
        </p>
      )}
    </Card>
  );
}
