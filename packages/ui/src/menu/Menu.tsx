import { say } from '../say';
import { Check } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';
import { floating, listLine, wrap } from '../classes';
import { cn } from '../cn';

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

/** One of several values, chosen in the menu. */
export interface MenuChoice {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onValueChange: (value: string) => void;
}

export interface MenuProps {
  /** The element that opens the menu: a Button or an IconButton. */
  trigger: ReactElement;
  items: (MenuItem | MenuChoice)[];
  loading?: boolean;
  defaultOpen?: boolean;
  labels?: { loading?: string; empty?: string };
}

const live = cn(
  listLine,
  'outline-none data-highlighted:bg-chosen data-disabled:cursor-not-allowed data-disabled:opacity-60',
  // The ring: the highlighted item is the one that has the focus.
  'data-highlighted:outline-2 data-highlighted:outline-focus',
);

function Choice({ label, value, options, onValueChange }: MenuChoice) {
  return (
    <DropdownMenu.RadioGroup aria-label={label} value={value} onValueChange={onValueChange}>
      <DropdownMenu.Label className={cn('px-3 py-1 text-small text-text-muted', wrap)}>
        {label}
      </DropdownMenu.Label>
      {options.map((one) => (
        <DropdownMenu.RadioItem key={one.value} value={one.value} className={live}>
          <span className="size-4 shrink-0">
            <DropdownMenu.ItemIndicator>
              <Check aria-hidden className="size-4" />
            </DropdownMenu.ItemIndicator>
          </span>
          <span className={wrap}>{one.label}</span>
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  );
}

export function Menu({ trigger, items, loading, defaultOpen = false, labels }: MenuProps) {
  const note = loading
    ? (labels?.loading ?? say('Loading'))
    : items.length === 0
      ? (labels?.empty ?? say('No actions'))
      : null;
  return (
    <DropdownMenu.Root defaultOpen={defaultOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          loop
          className={cn(floating, 'text-body flex flex-col p-1')}
        >
          {note !== null ? (
            <DropdownMenu.Item disabled className={cn(listLine, 'text-text-muted')}>
              <span className={wrap}>{note}</span>
            </DropdownMenu.Item>
          ) : (
            items.map((item) =>
              'options' in item ? (
                <Choice key={item.id} {...item} />
              ) : (
                <DropdownMenu.Item
                  key={item.id}
                  disabled={item.disabled ?? false}
                  onSelect={() => item.onSelect?.()}
                  className={cn(live, item.danger && 'text-danger')}
                >
                  {item.icon}
                  <span className={wrap}>{item.label}</span>
                </DropdownMenu.Item>
              ),
            )
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
