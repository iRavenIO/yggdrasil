// Raising a ceiling for a time: the amount, until when, what would be left, then the review.
import { EffectPanel, Field, Input, MoneyInput, Radio } from '@iraven/odin-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { endRaise, raiseCeiling, useRefresh } from '../../api/hooks/huginn';
import type { Ceiling, Cell } from '../../api/hooks/huginn';
import { Changes, useDraft } from '../../shell/editing';
import { Refusal, useFieldError } from '../models/common';
import { dollars, exact } from './amounts';
import { clock, raisedNow } from './pace';
import { UseBar } from './UseBar';

const DAYS = 31 * 86_400_000;

interface Value {
  amount: number | null;
  /** The end of the window, or a time of the person's choice. */
  choice: 'window' | 'chosen';
  until: string;
}

export function RaiseEditor({ one, cell, name }: { one: Ceiling; cell: Cell; name: string }) {
  const { t, i18n } = useTranslation();
  const refresh = useRefresh();
  const held = raisedNow(one);
  const stored: Value = {
    amount: held ? one.raised_credits : null,
    choice: held && one.raised_until !== cell.resets_at ? 'chosen' : 'window',
    until: held ? one.raised_until! : '',
  };
  const draft = useDraft({ version: one.version, value: stored });
  const { value } = draft;
  const [error, setError] = useState<unknown>();
  const at = useFieldError(error);
  const [open, setOpen] = useState<string[]>([]);
  const money = (credits: number) => dollars(credits, t('page.meter.tooLarge'));
  const set = (part: Partial<Value>) => {
    draft.set({ ...value, ...part });
    setOpen([]);
  };
  const endOf = (of: Value) => (of.choice === 'window' ? cell.resets_at : of.until);
  const until = endOf(value);
  const inTime = (end: string) => {
    const left = Date.parse(end) - Date.now();
    return left > 0 && left <= DAYS;
  };
  const enough = value.amount !== null && value.amount > one.limit_credits;
  const left =
    value.amount !== null && exact(value.amount)
      ? value.amount - cell.settled - cell.held
      : undefined;
  const windowChoice = () => {
    const end = new Date(cell.resets_at);
    const midnight = end.getHours() === 0 && end.getMinutes() === 0;
    if (one.window === 'day' && midnight) return t('page.ceilings.untilMidnight');
    if (one.window === 'week' || one.window === 'month') {
      return t(`page.ceilings.untilEnd.${one.window}`);
    }
    return t('page.ceilings.untilTime', { time: clock(i18n.language, cell.resets_at) });
  };
  /** A time as the field of the browser writes it, in the zone of this computer. */
  const local = (instant: string) => {
    const date = new Date(instant);
    if (Number.isNaN(date.getTime())) return '';
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h2 className="text-lead font-semibold">{t('page.ceilings.raiseTitle')}</h2>
      <EffectPanel
        title={t('change.effect')}
        effect={
          value.amount !== null && left !== undefined && enough ? (
            <>
              <UseBar
                cell={{ ...cell, limit_credits: value.amount }}
                warn={one.warn_percent}
                label={name}
              />
              <p className="font-medium">
                {left > 0
                  ? t('page.ceilings.left', { amount: money(left) })
                  : t('page.ceilings.stillFull')}
              </p>
              {inTime(until) && (
                <p className="text-body">
                  {t('page.ceilings.then', {
                    until: clock(i18n.language, until),
                    limit: money(one.limit_credits),
                  })}
                </p>
              )}
            </>
          ) : (
            <p className="text-body">
              {t('page.ceilings.mustBeMore', { limit: money(one.limit_credits) })}
            </p>
          )
        }
      >
        <form
          aria-label={t('page.ceilings.raiseTitle')}
          className="flex min-w-0 flex-col gap-3"
          noValidate
          onSubmit={(event) => event.preventDefault()}
        >
          <Field
            label={t('page.ceilings.newLimit')}
            error={
              open.includes('amount')
                ? t('page.ceilings.mustBeMore', { limit: money(one.limit_credits) })
                : at('raised_credits')
            }
          >
            <MoneyInput
              key={draft.key}
              defaultValue={value.amount}
              onValueChange={(amount) => set({ amount })}
            />
          </Field>
          <Field label={t('page.ceilings.howLong')} error={at('raised_until')}>
            <Radio
              value={value.choice}
              onValueChange={(choice) => set({ choice: choice === 'chosen' ? 'chosen' : 'window' })}
              options={[
                { value: 'window', label: windowChoice() },
                { value: 'chosen', label: t('page.ceilings.chosen') },
              ]}
            />
          </Field>
          {value.choice === 'chosen' && (
            <Field
              label={t('page.ceilings.chosenTime')}
              error={open.includes('until') ? t('page.ceilings.badTime') : undefined}
            >
              <Input
                type="datetime-local"
                value={local(value.until)}
                onChange={(event) => {
                  const date = new Date(event.target.value);
                  set({ until: Number.isNaN(date.getTime()) ? '' : date.toISOString() });
                }}
              />
            </Field>
          )}
          <Refusal error={error} />
        </form>
      </EffectPanel>
      <Changes
        draft={draft}
        objectId={one.id}
        refresh={refresh}
        onError={setError}
        describe={(of) => [
          {
            id: 'limit',
            label: t('page.ceilings.limit'),
            text: money(of.amount ?? one.limit_credits),
          },
          {
            id: 'until',
            label: t('page.ceilings.howLong'),
            text: of.amount === null ? t('common.none') : clock(i18n.language, endOf(of)),
          },
        ]}
        action={(_, after) =>
          t('page.ceilings.raiseTo', {
            limit: money(after.amount ?? one.limit_credits),
            until: clock(i18n.language, endOf(after)),
          })
        }
        ready={() => {
          const wanting = [...(enough ? [] : ['amount']), ...(inTime(until) ? [] : ['until'])];
          setOpen(wanting);
          return wanting.length === 0;
        }}
        // No amount is no raise: what Undo goes back to.
        write={async (of, version) =>
          of.amount === null
            ? await endRaise(one.id)
            : await raiseCeiling(one.id, {
                version,
                raised_credits: of.amount,
                raised_until: endOf(of),
              })
        }
      />
    </div>
  );
}
