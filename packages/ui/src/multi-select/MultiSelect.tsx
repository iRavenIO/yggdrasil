import { say } from '../say';
import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import { chip, mutedText, wrap } from '../classes';
import { IconButton } from '../icon-button/IconButton';
import { OptionList, type OptionListLabels } from '../picker/OptionList';
import { PickerPopover } from '../picker/PickerPopover';
import type { SelectOption } from '../select/Select';
import { useControllable } from '../use-controllable';

export interface MultiSelectProps {
  options: SelectOption[];
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (values: string[]) => void;
  defaultOpen?: boolean;
  disabled?: boolean;
  loading?: boolean;
  id?: string;
  'aria-label'?: string;
  labels?: OptionListLabels & {
    placeholder?: string;
    options?: string;
    remove?: string;
    none?: string;
    count?: (count: number) => string;
  };
}

export function MultiSelect({
  options,
  value,
  defaultValue = [],
  onValueChange,
  defaultOpen = false,
  disabled = false,
  loading = false,
  labels,
  ...rest
}: MultiSelectProps) {
  const [chosen, setChosen] = useControllable(value, defaultValue, onValueChange);
  const [open, setOpen] = useState(defaultOpen);
  const root = useRef<HTMLDivElement>(null);
  const name = labels?.options ?? say('Options');
  const labelOf = (item: string) => options.find((option) => option.value === item)?.label ?? item;
  const toggle = (item: string) =>
    setChosen(chosen.includes(item) ? chosen.filter((v) => v !== item) : [...chosen, item]);
  const count = labels?.count ?? ((n: number) => say('{{n}} chosen', { n }));

  return (
    <div ref={root} className="flex min-w-0 flex-col gap-1">
      {chosen.length === 0 ? (
        <p className={mutedText}>{labels?.none ?? say('Nothing chosen')}</p>
      ) : (
        <ul className="flex min-w-0 flex-wrap gap-1">
          {chosen.map((item, at) => (
            <li key={item} className={chip}>
              <span className={wrap}>{labelOf(item)}</span>
              <IconButton
                label={`${labels?.remove ?? say('Remove')} ${labelOf(item)}`}
                icon={<X aria-hidden className="size-4" />}
                disabled={disabled}
                onClick={() => {
                  // The focus goes to the next item, or to the field when none is left.
                  const buttons = [...(root.current?.querySelectorAll('button') ?? [])];
                  const next = buttons[at + 1] ?? buttons[at - 1];
                  next?.focus();
                  toggle(item);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <PickerPopover
        {...rest}
        text={chosen.length === 0 ? (labels?.placeholder ?? say('Choose')) : count(chosen.length)}
        name={name}
        open={open}
        onOpenChange={setOpen}
        disabled={disabled}
      >
        <OptionList
          name={name}
          options={options}
          chosen={chosen}
          loading={loading}
          labels={labels}
          onPick={toggle}
        />
      </PickerPopover>
    </div>
  );
}
