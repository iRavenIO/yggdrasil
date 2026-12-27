import { say } from '../say';
import { useRef, useState } from 'react';
import { Button } from '../button/Button';
import { label as labelText } from '../classes';
import { cn } from '../cn';
import { Combobox, type ComboboxProps } from '../combobox/Combobox';
import {
  DateRangePicker,
  type DateRange,
  type DateRangePickerProps,
} from '../date-range-picker/DateRangePicker';
import { Field } from '../field/Field';
import { Input } from '../input/Input';
import { MultiSelect, type MultiSelectProps } from '../multi-select/MultiSelect';
import { Select, type SelectProps } from '../select/Select';
import { TagInput, type TagInputProps } from '../tag-input/TagInput';
import type { FilterDef, NumberRange } from './filters';

export interface FilterBarProps<F> {
  defs: FilterDef[];
  value: F;
  /** Given the filters that changed; one that was cleared is there with undefined. */
  onChange: (next: Partial<F>) => void;
  disabled?: boolean;
  /** Equal columns that fill the width, in place of a row that wraps. A phone has one. */
  columns?: 1 | 2;
  /** The page has a button of its own that clears them. */
  clearedByPage?: boolean;
  labels?: {
    filters?: string;
    any?: string;
    clear?: string;
    /** Said when the filters were cleared. */
    cleared?: string;
    from?: string;
    to?: string;
    /** The words of the controls within. */
    tags?: NonNullable<TagInputProps['labels']>;
    select?: NonNullable<SelectProps['labels']>;
    multi?: NonNullable<MultiSelectProps['labels']>;
    combobox?: NonNullable<ComboboxProps['labels']>;
    date?: NonNullable<DateRangePickerProps['labels']>;
  };
}

// The value of the choice that means no filter. A list of choices takes no empty value.
const none = '\u0000any';

/** Text is given when the member leaves the field or presses Enter, not at each letter. */
function Draft({
  value,
  onCommit,
  ...rest
}: {
  value: string;
  onCommit: (text: string) => void;
  type?: 'text' | 'number';
  disabled?: boolean;
  'aria-label'?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  // Back and forward change the value from outside.
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <Input
      {...rest}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
      }}
    />
  );
}

export function FilterBar<F>({
  defs,
  value,
  onChange,
  disabled = false,
  columns,
  clearedByPage = false,
  labels,
}: FilterBarProps<F>) {
  const values = value as Record<string, unknown>;
  const set = (key: string, next: unknown) => onChange({ [key]: next } as Partial<F>);
  const any = labels?.any ?? say('Any');
  const bar = useRef<HTMLDivElement>(null);
  // The values change after the press, by the address.
  const [cleared, setCleared] = useState<'asked' | 'done'>();
  const active = defs.some((def) => values[def.key] !== undefined);
  if (cleared === 'asked' && !active) setCleared('done');
  if (cleared === 'done' && active) setCleared(undefined);
  const clear = () => {
    // The button goes with the filters, so the focus goes to the first of them.
    bar.current?.querySelector<HTMLElement>('input, [role="combobox"]')?.focus();
    onChange(Object.fromEntries(defs.map((def) => [def.key, undefined])) as Partial<F>);
    setCleared('asked');
  };

  const control = (def: FilterDef) => {
    const { key, kind } = def;
    const current = values[key];
    const options = [{ value: none, label: any }, ...(def.options ?? [])];
    const pick = (next: string) => set(key, next === none ? undefined : next);
    const list = (next: unknown[]) => set(key, next.length ? next : undefined);
    switch (kind) {
      case 'select':
        return (
          <Select
            options={options}
            value={(current as string | undefined) ?? none}
            onValueChange={pick}
            disabled={disabled}
            {...(labels?.select && { labels: labels.select })}
          />
        );
      case 'multi':
        return (
          <MultiSelect
            options={def.options ?? []}
            value={(current as string[] | undefined) ?? []}
            onValueChange={list}
            disabled={disabled}
            {...(labels?.multi && { labels: labels.multi })}
          />
        );
      case 'tags':
        return (
          <TagInput
            value={(current as string[] | undefined) ?? []}
            onValueChange={list}
            disabled={disabled}
            labels={{ ...labels?.tags, ...(def.empty !== undefined && { empty: def.empty }) }}
          />
        );
      case 'date_range':
        return (
          <DateRangePicker
            value={(current as DateRange | undefined) ?? null}
            onValueChange={(next) => set(key, next ?? undefined)}
            disabled={disabled}
            {...(labels?.date && { labels: labels.date })}
          />
        );
      default:
        // A user or a group is chosen from the options; without them its id is typed.
        if ((kind === 'user' || kind === 'group') && def.options) {
          return (
            <Combobox
              options={options}
              value={(current as string | undefined) ?? none}
              onValueChange={pick}
              disabled={disabled}
              {...(labels?.combobox && { labels: labels.combobox })}
            />
          );
        }
        return (
          <Draft
            value={(current as string | undefined) ?? ''}
            onCommit={(text) => set(key, text || undefined)}
            disabled={disabled}
          />
        );
    }
  };

  const range = (def: FilterDef) => {
    const current = (values[def.key] as NumberRange | undefined) ?? {};
    const end = (name: 'min' | 'max', word: string) => (
      <div className="min-w-0 flex-1">
        <Draft
          type="number"
          aria-label={`${def.label} ${word}`}
          value={current[name]?.toString() ?? ''}
          disabled={disabled}
          onCommit={(text) => {
            const next: NumberRange = { ...current };
            if (text === '') delete next[name];
            else next[name] = Number(text);
            set(def.key, Object.keys(next).length ? next : undefined);
          }}
        />
      </div>
    );
    return (
      <fieldset key={def.key} className="flex min-w-0 flex-col gap-1">
        <legend className={labelText}>{def.label}</legend>
        <div className="flex min-w-0 gap-2">
          {end('min', labels?.from ?? say('from'))}
          {end('max', labels?.to ?? say('to'))}
        </div>
      </fieldset>
    );
  };

  return (
    <div
      ref={bar}
      role="group"
      aria-label={labels?.filters ?? say('Filters')}
      className={cn(
        'min-w-0 gap-3 text-body text-text',
        columns === undefined ? 'flex flex-wrap items-end' : 'grid grid-cols-1 items-start',
        columns === 2 && 'md:grid-cols-2',
      )}
    >
      {defs.map((def) =>
        def.kind === 'number_range' ? (
          range(def)
        ) : (
          <div
            key={def.key}
            className={cn('max-w-full min-w-0', columns === undefined && 'basis-(--width-sidebar)')}
          >
            <Field label={def.label}>{control(def)}</Field>
          </div>
        ),
      )}
      {active && !clearedByPage && (
        <Button variant="quiet" disabled={disabled} onClick={clear}>
          {labels?.clear ?? say('Clear filters')}
        </Button>
      )}
      <p role="status" className="sr-only">
        {cleared === 'done' && (labels?.cleared ?? say('Filters cleared'))}
      </p>
    </div>
  );
}
