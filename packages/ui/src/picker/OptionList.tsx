// The searched list that Combobox and MultiSelect share.
import { say } from '../say';
import type { ReactNode } from 'react';
import { Command, useCommandState } from 'cmdk';
import { Check } from 'lucide-react';
import { control, listLine, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import type { SelectOption } from '../select/Select';

export interface OptionListLabels {
  search?: string;
  empty?: string;
  loading?: string;
  chosen?: string;
}

// By the label only: the value may be an id that means nothing to the reader.
export const byLabel = (_value: string, search: string, keywords?: string[]) =>
  (keywords ?? []).join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    ? 1
    : 0;

export const itemClass = `${listLine} justify-between data-[disabled=true]:opacity-60 data-[selected=true]:bg-chosen`;

export function OptionList({
  name,
  options,
  chosen,
  onPick,
  loading = false,
  labels,
}: {
  name: string;
  options: SelectOption[];
  chosen: string[];
  onPick: (value: string) => void;
  loading?: boolean;
  labels?: OptionListLabels | undefined;
}) {
  return (
    <Command
      label={name}
      filter={byLabel}
      defaultValue={chosen[0] ?? ''}
      className="flex flex-col gap-1"
    >
      <Command.Input placeholder={labels?.search ?? say('Type to find')} className={control} />
      <Results
        name={name}
        loading={loading}
        empty={labels?.empty ?? say('Nothing found')}
        wait={labels?.loading ?? say('Loading')}
      >
        {options.map((option) => (
          <Command.Item
            key={option.value}
            value={option.value}
            keywords={[option.label]}
            disabled={option.disabled ?? false}
            onSelect={() => onPick(option.value)}
            className={itemClass}
          >
            <span className={wrap}>{option.label}</span>
            {chosen.includes(option.value) && (
              <span className="shrink-0">
                <Check aria-hidden className="size-4" />
                <span className="sr-only">{labels?.chosen ?? say('chosen')}</span>
              </span>
            )}
          </Command.Item>
        ))}
      </Results>
    </Command>
  );
}

/** The list and what is said instead of it. A list with no option is hidden: it would not be valid. */
export function Results({
  name,
  loading,
  empty,
  wait,
  children,
}: {
  name: string;
  loading: boolean;
  empty: string;
  wait: string;
  children: ReactNode;
}) {
  const none = useCommandState((state) => state.filtered.count === 0);
  return (
    <>
      {(loading || none) && (
        <p role="status" className={cn('p-2', mutedText)}>
          {loading ? wait : empty}
        </p>
      )}
      <Command.List
        label={name}
        hidden={loading || none}
        className="max-h-(--height-list) overflow-y-auto"
      >
        {!loading && children}
      </Command.List>
    </>
  );
}
