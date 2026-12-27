import { say } from '../say';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { Select as Radix } from 'radix-ui';
import { filterClass } from '../toggle-chip/ToggleChip';
import { control, floating, focusRing, listLine, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { useControl } from '../field/context';
import { useControllable } from '../use-controllable';
import './viewport.css';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  defaultOpen?: boolean;
  disabled?: boolean;
  loading?: boolean;
  id?: string;
  'aria-label'?: string;
  /** A filter in the shape of a ToggleChip; `on` says that it leaves something out. */
  chip?: { on: boolean };
  labels?: { placeholder?: string; empty?: string; loading?: string };
}

// Radix's Viewport adds a style element that hides its scrollbar. The content security policy
// refuses it, so the scrollbar shows, which is wanted. The Viewport cannot be left out: without it
// the arrows and typing to find do not work.
export function Select({
  options,
  value,
  defaultValue = '',
  onValueChange,
  defaultOpen,
  disabled = false,
  loading = false,
  chip,
  labels,
  ...rest
}: SelectProps) {
  const [selected, setSelected] = useControllable(value, defaultValue, onValueChange);
  const field = useControl(rest);
  const note = loading
    ? (labels?.loading ?? say('Loading'))
    : options.length === 0
      ? (labels?.empty ?? say('Nothing to choose'))
      : null;

  return (
    <Radix.Root
      value={selected}
      onValueChange={setSelected}
      disabled={disabled}
      {...(defaultOpen !== undefined && { defaultOpen })}
    >
      <Radix.Trigger
        {...field}
        aria-label={rest['aria-label']}
        aria-busy={loading || undefined}
        className={
          chip
            ? cn(filterClass(chip.on), 'md:max-w-(--width-cell)')
            : cn(control, 'flex items-center justify-between gap-2 text-start')
        }
      >
        <span {...(chip && { 'data-whole': '' })} className={chip ? 'min-w-0 truncate' : wrap}>
          <Radix.Value placeholder={labels?.placeholder ?? say('Choose')} />
        </span>
        {loading ? (
          <Loader2 aria-hidden className="size-4 shrink-0 animate-spin" />
        ) : (
          <ChevronDown aria-hidden className="size-4 shrink-0" />
        )}
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          position="popper"
          className={cn(
            floating,
            'text-body flex max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) flex-col p-1',
          )}
        >
          <Radix.Viewport>
            {/* A list needs an option, so what is said instead of one is a disabled option. */}
            {note && (
              <Radix.Item value="-" disabled className={cn('p-2', mutedText)}>
                <Radix.ItemText>{note}</Radix.ItemText>
              </Radix.Item>
            )}
            {!loading &&
              options.map((option) => (
                <Radix.Item
                  key={option.value}
                  value={option.value}
                  {...(option.disabled && { disabled: true })}
                  className={cn(
                    listLine,
                    'justify-between data-disabled:opacity-60 data-highlighted:bg-chosen',
                    focusRing,
                  )}
                >
                  <span className={wrap}>
                    <Radix.ItemText>{option.label}</Radix.ItemText>
                  </span>
                  <Radix.ItemIndicator>
                    <Check aria-hidden className="size-4 shrink-0" />
                  </Radix.ItemIndicator>
                </Radix.Item>
              ))}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
