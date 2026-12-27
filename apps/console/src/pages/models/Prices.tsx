import { locale } from '../../locale';
import { Button, DataTable, Field, Input, MoneyInput, Select } from '@iraven/odin-ui';
import type { ColumnDef } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { create, remove, useDrivers, usePrices, useProviders } from '../../api/hooks/huginn';
import type { ModelRoute, Price } from '../../api/hooks/huginn';
import { PageState } from '../../shell/states';
import { Delete, FormDialog, Refusal, useFieldError, useWrite, whole } from './common';
import { priceText, units, usualPer } from './money';

type Holding = 'now' | 'coming' | 'earlier';

/** Which price of each unit and tier holds now, which comes, and which held before. */
export function holding(prices: Price[], now: number): Map<string, Holding> {
  const newest = new Map<string, Price>();
  const at = (p: Price) => Date.parse(p.valid_from);
  const key = (p: Price) => `${p.unit} ${p.tier_from}`;
  for (const p of prices) {
    const was = newest.get(key(p));
    if (at(p) <= now && (!was || at(p) > at(was))) newest.set(key(p), p);
  }
  return new Map(
    prices.map((p) => [
      p.id,
      at(p) > now ? 'coming' : newest.get(key(p)) === p ? 'now' : 'earlier',
    ]),
  );
}

export function Prices({
  route,
  provider,
  mayWrite,
}: {
  route: ModelRoute;
  provider: string;
  mayWrite: boolean;
}) {
  const { t, i18n } = useTranslation();
  const prices = usePrices();
  const [adding, setAdding] = useState(false);
  const title = t('page.prices.of', { provider, model: route.upstream_model });
  const rows = (prices.data ?? [])
    .filter((p) => p.provider_id === route.provider_id && p.upstream_model === route.upstream_model)
    .sort(
      (a, b) =>
        a.unit.localeCompare(b.unit) ||
        a.tier_from - b.tier_from ||
        Date.parse(b.valid_from) - Date.parse(a.valid_from),
    );
  const state = holding(rows, Date.now());
  const amount = (p: Price) =>
    t('page.prices.amount', {
      amount: priceText(p.credits),
      per: p.per.toLocaleString(i18n.language),
    });
  const columns: ColumnDef<Price>[] = [
    {
      id: 'unit',
      header: t('page.prices.unit'),
      cell: ({ row }) => t(`page.prices.unit_${row.original.unit}`),
    },
    { id: 'from_tokens', header: t('page.prices.tier'), cell: ({ row }) => row.original.tier_from },
    {
      id: 'price',
      header: t('page.prices.price'),
      cell: ({ row: { original: p } }) => (
        <span title={t('page.prices.credits', { credits: p.credits, per: p.per })}>
          <bdi>{amount(p)}</bdi>
        </span>
      ),
    },
    {
      id: 'valid',
      header: t('page.prices.validFrom'),
      cell: ({ row }) => {
        const date = new Date(row.original.valid_from);
        return (
          <time dateTime={row.original.valid_from} title={date.toUTCString()}>
            {date.toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
        );
      },
    },
    {
      id: 'holds',
      header: t('page.catalogue.state'),
      cell: ({ row }) => t(`page.prices.${state.get(row.original.id) ?? 'earlier'}`),
    },
  ];
  if (mayWrite)
    columns.push({
      id: 'actions',
      header: t('common.actions'),
      // Only a price that does not hold yet may be taken back.
      cell: ({ row: { original: p } }) =>
        state.get(p.id) === 'coming' ? (
          <Delete
            name={t(`page.prices.unit_${p.unit}`)}
            text={t('page.prices.deleteText')}
            onDelete={() => remove('prices', p.id)}
          />
        ) : null,
    });

  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2">
      <h2 className="text-lead font-semibold wrap-anywhere">{title}</h2>
      {mayWrite && (
        <div>
          <Button onClick={() => setAdding(true)}>{t('page.prices.add')}</Button>
        </div>
      )}
      <PageState
        query={prices}
        isEmpty={() => rows.length === 0}
        empty={{ text: t('page.prices.empty') }}
      >
        {() => (
          <DataTable
            columns={columns}
            rows={rows}
            rowId={(p) => p.id}
            empty={{ title: t('page.prices.empty') }}
            labels={{ table: title, loadMore: t('common.loadMore') }}
          />
        )}
      </PageState>
      {adding && <Form route={route} onClose={() => setAdding(false)} />}
    </section>
  );
}

function Form({ route, onClose }: { route: ModelRoute; onClose: () => void }) {
  const { t } = useTranslation();
  const providers = useProviders();
  const drivers = useDrivers();
  const write = useWrite();
  const at = useFieldError(write.error);
  const [unit, setUnit] = useState('input_token');
  // Nothing typed yet: the field shows the proposed price, when there is one.
  const [typed, setTyped] = useState<{ credits: number | null; bad: boolean }>();
  const [from, setFrom] = useState('0');
  const [valid, setValid] = useState('');

  const kind = providers.data?.find((p) => p.id === route.provider_id)?.driver;
  const known = drivers.data
    ?.find((d) => d.name === kind)
    ?.models?.find((m) => m.upstream_model === route.upstream_model)?.prices?.[unit];
  const tierFrom = whole(from);
  const proposed = known?.find((tier) => tier.tier_from === tierFrom);
  const per = proposed?.per ?? usualPer(unit);
  const credits = typed ? typed.credits : (proposed?.credits ?? null);

  return (
    <FormDialog
      title={t('page.prices.add')}
      action={t('page.prices.confirm')}
      onClose={onClose}
      blocked={credits === null || typed?.bad === true || tierFrom === undefined}
      onSubmit={() =>
        write.run(() =>
          create('prices', {
            provider_id: route.provider_id,
            upstream_model: route.upstream_model,
            unit,
            credits,
            per,
            tier_from: tierFrom,
            ...(valid && { valid_from: new Date(valid).toISOString() }),
          }),
        )
      }
    >
      <p className="text-body">{t('page.prices.neverChanged')}</p>
      <Field label={t('page.prices.unit')} error={at('unit')}>
        <Select
          value={unit}
          onValueChange={(next) => {
            setUnit(next);
            setTyped(undefined);
          }}
          options={units.map((value) => ({ value, label: t(`page.prices.unit_${value}`) }))}
        />
      </Field>
      <Field
        label={t('page.prices.dollarsPer', { per })}
        error={at('credits') ?? at('per')}
        help={proposed && !typed ? t('page.prices.proposedNote') : undefined}
      >
        <MoneyInput
          value={credits}
          onValueChange={(next, error) => setTyped({ credits: next, bad: error !== null })}
          labels={{
            format: t('page.prices.badFormat'),
            negative: t('page.prices.negative'),
            decimals: t('page.prices.tooFine'),
            large: t('page.prices.tooLarge'),
          }}
        />
      </Field>
      <Field label={t('page.prices.tier')} error={at('tier_from')}>
        <Input inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} />
      </Field>
      <Field
        label={t('page.prices.validFrom')}
        help={t('page.prices.validHelp')}
        error={at('valid_from')}
      >
        <Input type="datetime-local" value={valid} onChange={(e) => setValid(e.target.value)} />
      </Field>
      <Refusal error={write.error} />
    </FormDialog>
  );
}
