import { say } from '../say';
import { Switch as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { focusRing, mutedText, off, wrap } from '../classes';
import { cn } from '../cn';
import { useControl } from '../field/context';
import { useControllable } from '../use-controllable';

export interface SwitchProps extends Omit<ComponentProps<typeof Radix.Root>, 'children'> {
  label: string;
  /** The label is for a screen reader only, where the name stands beside it already. */
  labelHidden?: boolean;
  /** The word of its state, which stands after it: no second mark is needed. */
  labels?: { on?: string; off?: string };
}

export function Switch({
  label,
  labelHidden = false,
  labels,
  className,
  checked,
  defaultChecked = false,
  onCheckedChange,
  ...rest
}: SwitchProps) {
  const [on, setOn] = useControllable(checked, defaultChecked, onCheckedChange);
  const field = useControl(rest);
  return (
    <div className="flex min-w-0 min-h-control items-center gap-2">
      <Radix.Root
        {...rest}
        {...field}
        checked={on}
        onCheckedChange={setOn}
        className={cn(
          'flex w-(--width-switch) shrink-0 cursor-pointer rounded-full border border-line-control bg-chosen p-px transition-colors duration-normal data-[state=checked]:border-primary-on-surface data-[state=checked]:bg-primary-on-surface',
          off,
          focusRing,
          className,
        )}
      >
        <Radix.Thumb className="block size-4 rounded-full bg-text-muted transition-transform duration-normal data-[state=checked]:bg-background data-[state=checked]:translate-x-(--width-switch-way) rtl:data-[state=checked]:-translate-x-(--width-switch-way)" />
      </Radix.Root>
      <label htmlFor={field.id} className={labelHidden ? 'sr-only' : cn('text-body', wrap)}>
        {label}
      </label>
      {/* The switch itself says it to a screen reader. */}
      <span aria-hidden className={cn(mutedText, 'shrink-0')}>
        {on ? (labels?.on ?? say('On')) : (labels?.off ?? say('Off'))}
      </span>
    </div>
  );
}
