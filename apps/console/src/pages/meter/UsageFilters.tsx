// The filters of the usage page: one row of chips that open what they need. All of it is the address.
import {
  Button,
  Checkbox,
  DateRangePicker,
  Field,
  FilterBar,
  OpenChip,
  Popover,
  useUrlFilters,
} from '@iraven/odin-ui';
import type { FilterDef } from '@iraven/odin-ui';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useControlWords } from '../../shell/control-words';
import { useNameOf } from '../../shell/useNameOf';
import { daysText } from '../traces/filter';
import { filterKeys, groupable } from './course';
import type { Group } from './course';
import { firstDay, today, zone } from './days';

type Values = Record<string, string | undefined>;

const parts = [
  { id: 'who', keys: ['user', 'group', 'key'] },
  { id: 'what', keys: ['name', 'model', 'provider'] },
] as const;

export function UsageFilters(props: {
  from: string;
  to: string;
  onRange: (range: { from: string; to: string } | null) => void;
  /** Left out where nothing is summed. */
  groups?: Group[] | undefined;
  onGroup: (group: Group, on: boolean) => void;
}) {
  const { from, to, onRange, groups, onGroup } = props;
  const { t } = useTranslation();
  const controls = useControlWords();
  const defs = useMemo<FilterDef[]>(
    () => filterKeys.map((key) => ({ key, label: t(`page.usage.find.${key}`), kind: 'text' })),
    [t],
  );
  const [values, setValues] = useUrlFilters<Values>(defs);
  const row = useRef<HTMLDivElement>(null);
  // The address changes after the press.
  const [cleared, setCleared] = useState<'asked' | 'done'>();
  const active = defs.some((def) => values[def.key] !== undefined);
  if (cleared === 'asked' && !active) setCleared('done');
  if (cleared === 'done' && active) setCleared(undefined);
  const nameOf = useNameOf(Object.values(values));
  const days = daysText({ from, to });

  return (
    // Where there is little room the row is moved sideways; the room around it is for the line of the focus.
    <div
      ref={row}
      role="group"
      aria-label={t('page.usage.filters')}
      className="-m-1 flex min-w-0 items-center gap-2 p-1 max-lg:overflow-x-auto lg:flex-wrap"
    >
      <Popover
        sheet
        labels={{ close: t('common.cancelClose') }}
        label={t('page.usage.range')}
        trigger={<OpenChip on words={days} aria-label={`${t('page.usage.range')}: ${days}`} />}
      >
        <Field label={t('page.usage.range')}>
          <DateRangePicker
            labels={controls.date}
            value={{ from, to }}
            // What has not come has no usage, and the service takes no longer range.
            min={firstDay}
            max={() => today(zone())}
            maxDays={400}
            onValueChange={(range) => onRange(range ?? null)}
          />
        </Field>
      </Popover>
      {parts.map(({ id, keys }) => {
        const name = t(`page.usage.${id}`);
        const own = defs.filter((def) => keys.some((key) => key === def.key));
        const set = own
          .flatMap((def) => values[def.key] ?? [])
          .map((one) => nameOf.name(one) ?? one);
        return (
          <Popover
            key={id}
            sheet
            labels={{ close: t('common.cancelClose') }}
            label={name}
            trigger={
              <OpenChip
                on={set.length > 0}
                words={set.length > 0 ? `${name}: ${set.join(', ')}` : name}
              />
            }
          >
            <FilterBar
              columns={1}
              clearedByPage
              defs={own}
              value={values}
              onChange={setValues}
              labels={{ ...controls, filters: name }}
            />
          </Popover>
        );
      })}
      {groups && (
        <Popover
          sheet
          labels={{ close: t('common.cancelClose') }}
          label={t('page.usage.groupBy')}
          trigger={
            <OpenChip
              on={groups.length > 0}
              words={
                groups.length > 0
                  ? t('page.usage.grouped', {
                      groups: groups.map((one) => t(`page.usage.by.${one}`)).join(', '),
                    })
                  : t('page.usage.notGrouped')
              }
            />
          }
        >
          <fieldset className="grid min-w-0 grid-cols-2 gap-x-3">
            <legend className="mb-2 font-semibold">{t('page.usage.groupBy')}</legend>
            {groupable.map((group) => (
              <Checkbox
                key={group}
                label={t(`page.usage.by.${group}`)}
                checked={groups.includes(group)}
                disabled={groups.length >= 3 && !groups.includes(group)}
                onCheckedChange={(on) => onGroup(group, on === true)}
              />
            ))}
          </fieldset>
        </Popover>
      )}
      {active && (
        <Button
          variant="quiet"
          className="shrink-0"
          onClick={() => {
            // The button goes with the filters, so the focus goes to the first of them.
            row.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
            setValues(Object.fromEntries(defs.map((def) => [def.key, undefined])));
            setCleared('asked');
          }}
        >
          {t('page.usage.clear')}
        </Button>
      )}
      <p role="status" className="sr-only">
        {cleared === 'done' && t('common.controls.cleared')}
      </p>
    </div>
  );
}
