// How one ceiling stands: the sentence when it is full or near, what is used, at what pace, and who
// filled it. Each part that cannot be read says so and the others stand.
import { Button, toast } from '@iraven/odin-ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { api } from '../../api/client';
import type { components } from '../../api/generated/odin';
import { endRaise, useRefresh, useSpending, useUsage } from '../../api/hooks/huginn';
import type { Ceiling, Cell } from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { useNameOf } from '../../shell/useNameOf';
import { writeFailed } from '../../shell/write-failed';
import { Failure } from '../access/common';
import { dollars } from './amounts';
import { today, zone } from './days';
import { clock, levelOf, paceOf, raisedNow } from './pace';
import { UseBar } from './UseBar';

export function About({
  one,
  cell,
  name,
  children,
}: {
  one: Ceiling;
  cell: Cell | undefined;
  name: string;
  /** What may be done about it: it stands before who filled it. */
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  const each = one.subject_kind.endsWith('_default');
  const spent = useSpending(one.id, !each);
  const refused = spent.data?.spending?.refused ?? 0;
  const level = levelOf(one, cell, refused);
  const money = (credits: number) => dollars(credits, t('page.meter.tooLarge'));
  if (each || !one.enabled) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <p className="text-body">
          {t(each ? 'page.ceilings.perSubject' : 'page.ceilings.notCounted')}
        </p>
        {children}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-5">
      {cell && level !== 'rest' && (
        <Said one={one} cell={cell} name={name} full={level === 'full'} refused={refused} />
      )}
      {cell && (
        <div className="flex max-w-(--width-read) min-w-0 flex-col gap-2">
          <UseBar cell={cell} warn={one.warn_percent} label={name} />
          <p className="text-body text-text-muted">
            {t('page.ceilings.again', { when: clock(i18n.language, cell.resets_at) })}
          </p>
          {raisedNow(one) && <Raised one={one} mayEnd={me.can('huginn.ceilings.write')} />}
          {level !== 'full' && me.can('huginn.usage.read') && <Pace one={one} cell={cell} />}
        </div>
      )}
      {children}
      <Failure error={spent.error} />
      {spent.data && !spent.data.spending && (
        <p className="text-body text-text-muted">
          {t(
            spent.data.unavailable === 'permission'
              ? 'page.ceilings.notAllowed'
              : 'page.ceilings.noStore',
          )}
        </p>
      )}
      {spent.data?.spending && (
        <Filled spending={spent.data.spending} from={spent.data.starts_at} money={money} />
      )}
    </div>
  );
}

/** The raised limit, until when, and the way to end it early. */
function Raised({ one, mayEnd }: { one: Ceiling; mayEnd: boolean }) {
  const { t, i18n } = useTranslation();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const money = (credits: number) => dollars(credits, t('page.meter.tooLarge'));
  const end = () => {
    setBusy(true);
    void endRaise(one.id)
      .then(() => toast({ title: t('page.ceilings.ended'), tone: 'success' }), writeFailed)
      .finally(() => {
        setBusy(false);
        void refresh();
      });
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <p className="font-medium">
        {t('page.ceilings.raisedUntil', {
          raised: money(one.raised_credits!),
          until: clock(i18n.language, one.raised_until!),
          limit: money(one.limit_credits),
        })}
      </p>
      {mayEnd && (
        <Button loading={busy} onClick={end}>
          {t('page.ceilings.end')}
        </Button>
      )}
    </div>
  );
}

function Said({
  one,
  cell,
  name,
  full,
  refused,
}: {
  one: Ceiling;
  cell: Cell;
  name: string;
  full: boolean;
  refused: number;
}) {
  const { t, i18n } = useTranslation();
  const me = useMember();
  // Since when it is full is what its alert says; without the right to alerts it is not said.
  const key = `huginn.ceiling.${full ? 'reached' : 'warn'}${one.subject_id && `.${one.subject_id}`}`;
  const alerts = useQuery({
    queryKey: ['odin', 'alerts', 'open'],
    enabled: me.can('odin.alerts.read'),
    queryFn: ({ signal }) =>
      api<components['schemas']['AlertPage']>('GET', '/odin/v1/alerts', {
        query: { state: 'open', limit: 100 },
        signal,
      }),
  });
  const since = alerts.data?.alerts.find(
    (alert) => alert.key === key && Date.parse(alert.first_at) >= Date.parse(cell.starts_at),
  )?.first_at;
  return (
    <div
      className={`flex min-w-0 flex-col items-start gap-2 border-s-4 ps-3 ${full ? 'border-danger' : 'border-warning'}`}
    >
      <p className="text-lead font-semibold wrap-anywhere">
        {full
          ? t('page.ceilings.isFull', { name, until: clock(i18n.language, cell.resets_at) })
          : t('page.ceilings.isNear', { name })}
      </p>
      {since && <p>{t('page.ceilings.since', { time: clock(i18n.language, since) })}</p>}
      {refused > 0 && <p>{t('page.ceilings.refused', { count: refused })}</p>}
      {refused > 0 && me.can('saga.traces.read') && (
        <Link
          className="inline-flex min-h-control items-center underline"
          to={`/traces?status=refused&from=${encodeURIComponent(cell.starts_at)}`}
        >
          {t('page.ceilings.seeRefused')}
        </Link>
      )}
    </div>
  );
}

/** At the present rate, when it is full. Needs the number of calls of the window. */
function Pace({ one, cell }: { one: Ceiling; cell: Cell }) {
  const { t, i18n } = useTranslation();
  const tz = zone();
  const kind = one.subject_kind;
  const usage = useUsage({
    from: today(tz, new Date(cell.starts_at)),
    to: today(tz),
    tz,
    group_by: 'none',
    ...(kind === 'group' && { group: one.subject_id }),
    ...(kind === 'user' && { user: one.subject_id }),
    ...(kind === 'key' && { key: one.subject_id }),
  });
  const at = usage.data && paceOf(cell, usage.data.totals.calls, Date.now());
  if (!at) return null;
  return <p className="text-body">{t('page.ceilings.pace', { time: clock(i18n.language, at) })}</p>;
}

type Spending = NonNullable<NonNullable<ReturnType<typeof useSpending>['data']>['spending']>;

/** Each share leads to the calls of that person, key or name since the window began. */
function Filled({
  spending,
  from,
  money,
}: {
  spending: Spending;
  from: string;
  money: (credits: number) => string;
}) {
  const { t } = useTranslation();
  const me = useMember();
  const ids = [spending.by_user, spending.by_key].flatMap((list) =>
    (list?.top ?? []).map((share) => share.id),
  );
  const nameOf = useNameOf(ids);
  const tz = zone();
  const traces = me.can('saga.traces.read');
  const trace = (key: string, id: string) => `/traces?${new URLSearchParams({ [key]: id, from })}`;
  const used = (key: string, id: string) =>
    `/usage?${new URLSearchParams({ tab: 'calls', [key]: id, from: today(tz, new Date(from)), to: today(tz) })}`;
  const lists = [
    {
      id: 'people',
      shares: spending.by_user,
      to: (id: string) => (traces ? trace('user', id) : used('user', id)),
    },
    // A list of traces takes no key; the calls of usage do.
    { id: 'keys', shares: spending.by_key, to: (id: string) => used('key', id) },
    {
      id: 'names',
      shares: spending.by_name,
      to: (id: string) => (traces ? trace('name', id) : used('name', id)),
    },
  ];
  return (
    <section aria-labelledby="filled" className="flex min-w-0 flex-col gap-3">
      <h2 id="filled" className="text-lead font-semibold">
        {t('page.ceilings.filled')}
      </h2>
      {lists.map(
        ({ id, shares, to }) =>
          shares &&
          (shares.top.length > 0 || shares.other_credits > 0) && (
            <div key={id} className="flex max-w-(--width-read) min-w-0 flex-col">
              <h3 className="font-semibold">{t(`page.ceilings.by.${id}`)}</h3>
              <ul>
                {shares.top.map((share) => (
                  <li
                    key={share.id}
                    className="flex min-w-0 justify-between gap-3 border-b border-border py-2"
                  >
                    <Link className="min-w-0 underline wrap-anywhere" to={to(share.id)}>
                      <bdi>{id === 'names' ? share.id : nameOf.said(share.id)}</bdi>
                    </Link>
                    <bdi>{money(share.credits)}</bdi>
                  </li>
                ))}
                {shares.other_credits > 0 && (
                  <li className="flex justify-between gap-3 py-2 text-text-muted">
                    <span>{t('page.ceilings.rest')}</span>
                    <bdi>{money(shares.other_credits)}</bdi>
                  </li>
                )}
              </ul>
            </div>
          ),
      )}
    </section>
  );
}
