// Step 2: one call to a name, after its model and the most it can cost were said; and the same as code.
import { Button, buttonClass, CopyButton, Field, Select, Tabs } from '@iraven/odin-ui';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ApiError } from '../../api/client';
import {
  useGuards,
  useModels,
  useNames,
  usePrices,
  useProviders,
  useRoutes,
  useRules,
} from '../../api/hooks/huginn';
import { useMember } from '../../auth/useMember';
import { leastRole } from '../../permissions';
import { Failure } from '../access/common';
import { addDays, today, zone } from '../meter/days';
import { priceText } from '../models/money';
import { codeOf, languages } from './code';
import { bodyOf, output, plan } from './cost';
import type { Known, Plan } from './cost';
import { sentAt } from './mark';
import { ownPress } from './press';
import { useCallable } from './queries';
import type { useSend } from './queries';
import { Asking } from './Start';

interface Answered {
  done: boolean;
  known: boolean;
  error: unknown;
  isFetching: boolean;
  refetch: () => void;
}

export function CallStep({
  sent,
  answered,
  main,
}: {
  sent: ReturnType<typeof useSend>;
  answered: Answered;
  /** Its button is the main one of the page. */
  main: boolean;
}) {
  const { t } = useTranslation();
  const callable = useCallable();
  const lists = {
    names: useNames(),
    models: useModels(),
    routes: useRoutes(),
    providers: useProviders(),
    prices: usePrices(),
    rules: useRules(),
    guards: useGuards(),
  };
  const [chosen, setChosen] = useState('');
  // The time the prices are read for; it moves on when a press finds another amount.
  const [now, setNow] = useState(() => Date.now());

  const all = [callable, ...Object.values(lists)];
  const { names, models, routes, providers, prices, rules, guards } = lists;
  const known: Known | undefined = names.data &&
    models.data &&
    routes.data &&
    providers.data &&
    prices.data &&
    rules.data &&
    guards.data && {
      names: names.data,
      models: models.data,
      routes: routes.data,
      providers: providers.data,
      prices: prices.data,
      rules: rules.data,
      guards: guards.data,
    };
  if (!known || !callable.data) {
    const failed = all.filter((one) => one.isError);
    return (
      <Asking
        query={{
          error: failed[0]?.error,
          isFetching: failed.some((one) => one.isFetching),
          refetch: () => failed.forEach((one) => void one.refetch()),
        }}
      />
    );
  }

  const offers = known.names.flatMap((name) => {
    const planned =
      name.enabled && callable.data.includes(name.name) ? plan(name, known, now) : undefined;
    return planned ? [{ name: name.name, planned }] : [];
  });
  const offer = offers.find((one) => one.name === chosen) ?? offers[0];

  return (
    <>
      {answered.done && (
        <div className="flex max-w-(--width-read) min-w-0 flex-col gap-1">
          {sent.said ? (
            <>
              <p>{t(sent.said.text ? 'page.start.answer' : 'page.start.noText')}</p>
              {sent.said.text && (
                <blockquote dir="auto" className="border-s-2 border-border ps-3 wrap-anywhere">
                  {sent.said.text}
                </blockquote>
              )}
            </>
          ) : (
            <p>{t('page.start.callStands')}</p>
          )}
        </div>
      )}
      {!offer && <NoName known={known} main={main} />}
      {offer && (
        <>
          {offers.length > 1 && (
            <Field label={t('page.start.name')}>
              <Select
                value={offer.name}
                disabled={sent.busy}
                onValueChange={setChosen}
                options={offers.map(({ name }) => ({ value: name, label: name }))}
              />
            </Field>
          )}
          {!answered.done &&
            (answered.known || sent.busy ? (
              <Send
                main={main}
                name={offer.name}
                planned={offer.planned}
                known={known}
                sent={sent}
                press={() => {
                  // A price may have begun while the page stood: then the new amount is shown first.
                  const at = Date.now();
                  const name = known.names.find((one) => one.name === offer.name);
                  const most = name && plan(name, known, at)?.most;
                  if (most === offer.planned.most) sent.send(offer.name, offer.planned.limit);
                  else setNow(at);
                }}
              />
            ) : (
              <Asking query={answered} />
            ))}
          <div className="flex w-full min-w-0 flex-col gap-2">
            <h3 className="font-semibold">{t('page.start.code')}</h3>
            <p className="max-w-(--width-read)">{t('page.start.codeText')}</p>
            <Tabs
              labels={{ list: t('page.start.languages') }}
              tabs={languages.map((language) => {
                const says = t(`page.start.language.${language}`);
                const body = bodyOf(offer.name, offer.planned.limit);
                const code = codeOf(language, window.location.origin, body);
                return {
                  id: language,
                  label: says,
                  content: (
                    <div className="flex min-w-0 flex-col items-start gap-2">
                      <pre
                        dir="ltr"
                        tabIndex={0}
                        aria-label={t('page.start.codeOf', { language: says })}
                        className="w-full min-w-0 overflow-x-auto rounded-row border border-border bg-card p-3 font-mono text-small"
                      >
                        <code>{code}</code>
                      </pre>
                      <CopyButton
                        text={code}
                        label={t('page.start.copyCode')}
                        copied={t('page.start.codeCopied', { language: says })}
                        failed={t('common.copyFailed')}
                      />
                    </div>
                  ),
                };
              })}
            />
          </div>
        </>
      )}
    </>
  );
}

/** What will be sent, to which model and for how much at most; then the button. */
function Send({
  name,
  planned,
  known,
  sent,
  press,
  main,
}: {
  name: string;
  planned: Plan;
  known: Known;
  sent: ReturnType<typeof useSend>;
  press: () => void;
  main: boolean;
}) {
  const me = useMember();
  const [before] = useState(sentAt);
  const { t, i18n } = useTranslation();
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' });
  const said = planned.order.map(({ model, route }) =>
    t('page.start.route', {
      model: model.slug,
      provider: known.providers.find((one) => one.id === route.provider_id)?.name ?? '',
    }),
  );
  const amount = priceText(planned.most);
  const to = today(zone());
  const mine = { tab: 'calls', user: me.id, from: addDays(to, -1), to };
  const usage = (
    <Link to={`/usage?${new URLSearchParams(mine).toString()}`} className="underline">
      {' '}
    </Link>
  );
  return (
    <>
      <div className="flex max-w-(--width-read) min-w-0 flex-col gap-1 wrap-anywhere">
        <p>{t('page.start.asks', { name })}</p>
        <p>
          {planned.sure
            ? t('page.start.first', { route: said[0] })
            : t('page.start.oneOf', { routes: list.format(said) })}{' '}
          {planned.sure &&
            said.length > 1 &&
            t('page.start.then', { routes: list.format(said.slice(1)) })}
        </p>
        <p>
          {t(planned.order.length > 1 ? 'page.start.mostAll' : 'page.start.most', { amount })}{' '}
          {planned.rule && t('page.start.rule')} {planned.guard && t('page.start.guard')}
        </p>
        <p>{t('page.start.beyond', { tokens: output })}</p>
      </div>
      {before && !sent.busy && !sent.error && (
        <p className="max-w-(--width-read) border-s-2 border-warning ps-3">
          <Trans
            i18nKey="page.start.sentBefore"
            values={{ time: before.toLocaleTimeString(i18n.language, { timeStyle: 'short' }) }}
            components={{ a: usage }}
          />
        </p>
      )}
      {sent.error && (
        <div className="flex max-w-(--width-read) min-w-0 flex-col gap-1">
          <Failure error={sent.error} />
          <p>
            <Trans
              i18nKey={
                sent.error instanceof ApiError && sent.error.code === 'ceiling_reached'
                  ? 'page.start.ceiling'
                  : 'page.start.unknown'
              }
              components={{ a: usage }}
            />
          </p>
        </div>
      )}
      <Button variant={main ? 'primary' : 'secondary'} loading={sent.busy} {...ownPress(press)}>
        {t('page.start.send')}
      </Button>
    </>
  );
}

/** No name can take a call: where one is made, for who may. */
function NoName({ known, main }: { known: Known; main: boolean }) {
  const { t } = useTranslation();
  const me = useMember();
  const none = known.providers.length === 0;
  const needs = none ? 'huginn.providers.write' : 'huginn.names.write';
  return (
    <>
      <p className="max-w-(--width-read)">{t('page.start.noName')}</p>
      {!me.can(needs) ? (
        <p>{t('page.start.nameNeeds', { role: t(`common.role.${leastRole([needs])}`) })}</p>
      ) : none ? (
        <Link to="/providers?new=1" className={buttonClass(main ? 'primary' : 'secondary')}>
          {t('page.overview.first.go_provider')}
        </Link>
      ) : (
        <Link to="/names" className={buttonClass(main ? 'primary' : 'secondary')}>
          {t('page.start.openNames')}
        </Link>
      )}
    </>
  );
}
