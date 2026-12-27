import { Check, Minus } from 'lucide-react';
import { Checkbox as Radix } from 'radix-ui';
import { useId, type ComponentProps } from 'react';
import { focusRing, off, wrap } from '../classes';
import { useControl } from '../field/context';
import { FieldError } from '../field/FieldError';

export interface CheckboxProps extends Omit<ComponentProps<typeof Radix.Root>, 'children'> {
  label: string;
  /** What is wrong with it, under the box. */
  error?: string | undefined;
}

export function Checkbox({ label, error, className, ...rest }: CheckboxProps) {
  const errorId = useId();
  const field = useControl(
    error
      ? {
          ...rest,
          'aria-invalid': true,
          'aria-describedby': [rest['aria-describedby'], errorId].filter(Boolean).join(' '),
        }
      : rest,
  );
  const line = (
    <div className="flex min-w-0 min-h-control items-center gap-2">
      <Radix.Root
        {...rest}
        {...field}
        className={`group flex size-4 shrink-0 items-center justify-center rounded-tick border border-line-control bg-field transition-colors duration-fast data-[state=checked]:border-primary-on-surface data-[state=checked]:bg-primary-on-surface data-[state=checked]:text-field data-[state=indeterminate]:border-primary-on-surface data-[state=indeterminate]:bg-primary-on-surface data-[state=indeterminate]:text-field aria-invalid:border-danger ${off} ${focusRing} ${className ?? ''}`}
      >
        <Radix.Indicator>
          <Check aria-hidden className="size-3 group-data-[state=indeterminate]:hidden" />
          <Minus aria-hidden className="hidden size-3 group-data-[state=indeterminate]:block" />
        </Radix.Indicator>
      </Radix.Root>
      <label htmlFor={field.id} className={`text-body ${wrap}`}>
        {label}
      </label>
    </div>
  );
  if (!error) return line;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {line}
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}
