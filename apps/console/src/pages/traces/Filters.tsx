// The filter bar of the traces, the sessions and the live page. It reads and writes the address.
import { DateRangePicker, Field, FilterBar, OpenChip, Popover } from '@iraven/odin-ui';
import type { FilterDef } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { useControlWords } from '../../shell/control-words';
import { firstDay, today, zone } from '../meter/days';
import {
  daysOf,
  daysText,
  instantsOf,
  lists,
  readFilter,
  scoreParts,
  single,
  statuses,
} from './filter';
import type { Read } from './filter';
import { Marks, Search } from './Tools';

const kinds = ['call', 'agent', 'tool', 'retrieval', 'step', 'event', 'custom'];

/** The keys of the address that are a filter; the time has a control of its own. */
export const isFilter = (key: string) =>
  key !== 'from' &&
  key !== 'to' &&
  ([...single, ...lists].some((one) => one === key) ||
    key.startsWith('tag.') ||
    key.startsWith('score.'));

export function useFilter(live = false): Read {
  const [params] = useSearchParams();
  return readFilter(params, live);
}

export function Filters(props: {
  live?: boolean;
  /** Filters of this page in the row, after the search. */
  chips?: ReactNode;
  /** What stands above the fields behind "Filters"; it can close them. */
  more?: (close: () => void) => ReactNode;
  /** At the end of the row: what is no filter. */
  end?: ReactNode;
}) {
  const { live = false, chips, more, end } = props;
  const { t } = useTranslation();
  const controls = useControlWords();
  const [params, setParams] = useSearchParams();
  const { wrong } = readFilter(params, live);
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const label = (name: string) => t(`page.traces.filter.${name}`);
  const def = (key: string, kind: FilterDef['kind'], options?: string[]): FilterDef => ({
    key,
    kind,
    label: label(key),
    ...(options && { options: options.map((value) => ({ value, label: value })) }),
  });
  const defs: FilterDef[] = [
    def('user', 'text'),
    def('session', 'text'),
    { ...def('name', 'tags'), empty: t('page.traces.none.name') },
    { ...def('model', 'tags'), empty: t('page.traces.none.model') },
    { ...def('provider', 'tags'), empty: t('page.traces.none.provider') },
    def('tags', 'tags'),
    {
      ...def('status', 'select'),
      options: statuses.map((value) => ({ value, label: t(`page.traces.status.${value}`) })),
    },
    def('kind', 'select', kinds),
    def('min_credits', 'text'),
    def('max_credits', 'text'),
    def('min_ms', 'text'),
    def('max_ms', 'text'),
    ...(live
      ? []
      : [
          def('score_name', 'text'),
          def('score_op', 'select', ['above', 'below']),
          def('score_value', 'text'),
        ]),
  ];

  const scoreKey = [...params.keys()].find((key) => key.startsWith('score.'));
  const score = scoreKey === undefined ? { name: '', op: '' } : scoreParts(scoreKey);
  const value: Record<string, unknown> = {};
  for (const key of single) value[key] = params.get(key) ?? undefined;
  for (const key of lists) {
    // Each once, and no more than are told to be too many: an address can hold thousands.
    const all = [...new Set(params.getAll(key))].slice(0, 101);
    if (all.length) value[key] = all;
  }
  const tags = [...params].flatMap(([key, one]) =>
    // An entry without "=" is held as a name that ends in "=", and is shown as it was typed.
    key.startsWith('tag.')
      ? [key.endsWith('=') && one === '' ? key.slice(4, -1) : `${key.slice(4)}=${one}`]
      : [],
  );
  if (tags.length) value['tags'] = tags;
  value['score_name'] = score.name || undefined;
  value['score_op'] = score.op || undefined;
  value['score_value'] = (scoreKey && params.get(scoreKey)) || undefined;

  const change = (next: Record<string, unknown>) => {
    const out = new URLSearchParams(params);
    for (const [key, one] of Object.entries(next)) {
      if (key === 'tags' || key.startsWith('score_')) continue;
      out.delete(key);
      if (Array.isArray(one)) for (const item of one) out.append(key, String(item));
      else if (typeof one === 'string' && one !== '') out.set(key, one);
    }
    if ('tags' in next) {
      for (const key of [...out.keys()]) if (key.startsWith('tag.')) out.delete(key);
      for (const entry of Array.isArray(next['tags']) ? next['tags'] : []) {
        const text = String(entry);
        const at = text.indexOf('=');
        // An entry without "=" gets a name no tag can have, so that it is shown as wrong.
        if (at < 0) out.append(`tag.${text}=`, '');
        else out.append(`tag.${text.slice(0, at)}`, text.slice(at + 1));
      }
    }
    if (Object.keys(next).some((key) => key.startsWith('score_'))) {
      const of = (key: string, now: string) => (key in next ? String(next[key] ?? '') : now);
      const name = of('score_name', score.name);
      const op = of('score_op', score.op);
      const amount = of('score_value', String(value['score_value'] ?? ''));
      for (const key of [...out.keys()]) if (key.startsWith('score.')) out.delete(key);
      if (name || op || amount) out.set(`score.${name}.${op}`, amount);
    }
    if (out.toString() !== params.toString()) setParams(out);
  };

  // The picker shows the days of the two instants; the address holds the instants.
  const range = daysOf(params.get('from'), params.get('to'));

  // A range of instants that are not whole days is still said as its days.
  const chosen = range && daysText(range);

  // "Refused only" shows its own filter.
  const filtered = [...params].some(
    ([key, one]) => isFilter(key) && !(key === 'status' && one === 'refused' && chips),
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Search field={search} />
        {/* On a phone the rest is one row that is moved sideways; the room is for the line of the focus. */}
        <div className="-m-1 flex min-w-0 items-center gap-2 p-1 max-md:overflow-x-auto max-md:[&>*]:shrink-0 md:contents">
          {chips}
          {!live && (
            <Popover
              sheet
              labels={{ close: t('common.cancelClose') }}
              label={t('page.traces.range')}
              trigger={
                <OpenChip
                  on
                  data-range
                  words={chosen ?? t('page.traces.lastDay')}
                  aria-label={chosen ? `${t('page.traces.range')}: ${chosen}` : undefined}
                />
              }
            >
              <Field label={t('page.traces.range')}>
                <DateRangePicker
                  labels={controls.date}
                  value={range}
                  // No call has a time that has not come.
                  min={firstDay}
                  max={() => today(zone())}
                  onValueChange={(next) =>
                    change(next ? instantsOf(next) : { from: undefined, to: undefined })
                  }
                />
              </Field>
            </Popover>
          )}
          <Popover
            wide
            sheet
            labels={{ close: t('common.cancelClose') }}
            open={open}
            onOpenChange={setOpen}
            label={t('page.traces.filters')}
            trigger={<OpenChip on={filtered} words={t('page.traces.filter.title')} />}
          >
            <div className="flex min-w-0 flex-col gap-4">
              {more?.(() => setOpen(false))}
              <FilterBar
                columns={2}
                defs={defs}
                value={value}
                onChange={change}
                labels={{
                  ...controls,
                  filters: t('page.traces.filters'),
                  any: t('page.traces.any'),
                  clear: t('page.traces.clear'),
                  cleared: t('common.controls.cleared'),
                }}
              />
            </div>
          </Popover>
          {end && <div className="ms-auto flex items-center gap-2">{end}</div>}
        </div>
      </div>
      <Marks search={search} refusedSaid={chips !== undefined} />
      {wrong.length > 0 && (
        <p role="alert" className="text-body text-danger wrap-anywhere">
          {t('page.traces.wrong', { names: wrong.slice(0, 10).join(', ').slice(0, 200) })}
        </p>
      )}
    </div>
  );
}
