import { say } from '../say';
import { useState } from 'react';
import { OptionList, type OptionListLabels } from '../picker/OptionList';
import { PickerPopover } from '../picker/PickerPopover';
import type { SelectOption } from '../select/Select';
import { useControllable } from '../use-controllable';

export interface ComboboxProps {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  defaultOpen?: boolean;
  disabled?: boolean;
  loading?: boolean;
  id?: string;
  'aria-label'?: string;
  labels?: OptionListLabels & { placeholder?: string; options?: string };
}

export function Combobox({
  options,
  value,
  defaultValue = '',
  onValueChange,
  defaultOpen = false,
  disabled,
  loading = false,
  labels,
  ...rest
}: ComboboxProps) {
  const [selected, setSelected] = useControllable(value, defaultValue, onValueChange);
  const [open, setOpen] = useState(defaultOpen);
  const name = labels?.options ?? say('Options');
  const text =
    options.find((option) => option.value === selected)?.label ??
    labels?.placeholder ??
    say('Choose');
  return (
    <PickerPopover
      {...rest}
      text={text}
      name={name}
      open={open}
      onOpenChange={setOpen}
      disabled={disabled}
    >
      <OptionList
        name={name}
        options={options}
        chosen={selected ? [selected] : []}
        loading={loading}
        labels={labels}
        onPick={(next) => {
          setSelected(next);
          setOpen(false);
        }}
      />
    </PickerPopover>
  );
}
