import { say } from '../say';
import { RadioGroup } from 'radix-ui';
import { useContext, type ComponentProps } from 'react';
import { focusRing, mutedText, off, wrap } from '../classes';
import { FieldContext, useControl } from '../field/context';

export interface RadioOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface RadioProps extends Omit<ComponentProps<typeof RadioGroup.Root>, 'children'> {
  /** Name the group with a Field or with aria-label. */
  options: RadioOption[];
  labels?: { empty?: string };
}

export function Radio({ options, labels, className, ...rest }: RadioProps) {
  const field = useContext(FieldContext);
  const own = useControl(rest);
  if (options.length === 0)
    return <p className={mutedText}>{labels?.empty ?? say('No choices')}</p>;
  return (
    <RadioGroup.Root
      aria-labelledby={field?.labelId}
      {...rest}
      {...own}
      className={`flex min-w-0 flex-col ${className ?? ''}`}
    >
      {options.map((option) => (
        <div key={option.value} className="flex min-w-0 min-h-control items-center gap-2">
          <RadioGroup.Item
            id={`${own.id}-${option.value}`}
            value={option.value}
            disabled={option.disabled ?? false}
            className={`flex size-4 shrink-0 items-center justify-center rounded-full border border-line-control bg-field transition-colors duration-fast data-[state=checked]:border-primary-on-surface ${off} ${focusRing}`}
          >
            <RadioGroup.Indicator className="size-2 rounded-full bg-primary-on-surface" />
          </RadioGroup.Item>
          <label htmlFor={`${own.id}-${option.value}`} className={`text-body ${wrap}`}>
            {option.label}
          </label>
        </div>
      ))}
    </RadioGroup.Root>
  );
}
