// A button that opens a panel, for the fields that are not a text input.
import { ChevronDown } from 'lucide-react';
import { Popover as Radix } from 'radix-ui';
import { useContext, type ComponentProps, type ReactNode } from 'react';
import { control, floating, wrap } from '../classes';
import { cn } from '../cn';
import { FieldContext, useControl } from '../field/context';

export interface PickerPopoverProps {
  text: ReactNode;
  /** The name of the panel for a screen reader. */
  name: string;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
  icon?: ReactNode;
  id?: string | undefined;
  'aria-label'?: string | undefined;
  onOpenAutoFocus?: ComponentProps<typeof Radix.Content>['onOpenAutoFocus'];
}

export function PickerPopover({
  text,
  name,
  children,
  open,
  onOpenChange,
  disabled,
  invalid,
  describedBy,
  icon,
  onOpenAutoFocus,
  ...rest
}: PickerPopoverProps) {
  const field = useContext(FieldContext);
  const own = useControl({
    id: rest.id,
    'aria-describedby': describedBy,
    'aria-invalid': invalid || undefined,
  });
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Trigger
        {...own}
        type="button"
        disabled={disabled}
        aria-label={rest['aria-label']}
        // The name is the label (its own, or that of the field) and then what is chosen.
        aria-labelledby={
          rest['aria-label']
            ? `${own.id} ${own.id}-text`
            : field
              ? `${field.labelId} ${own.id}-text`
              : undefined
        }
        className={cn(control, 'flex items-center justify-between gap-2 text-start')}
      >
        <span id={`${own.id}-text`} className={wrap}>
          {text}
        </span>
        {icon ?? <ChevronDown aria-hidden className="size-4 shrink-0" />}
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align="start"
          aria-label={name}
          {...(onOpenAutoFocus && { onOpenAutoFocus })}
          className={cn(floating, 'text-body w-(--width-popover) p-2')}
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
