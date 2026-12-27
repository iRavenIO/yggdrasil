import type { ComponentProps } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { buttonShape } from '../button/Button';
import { chosen, wrap } from '../classes';
import { cn } from '../cn';
import { useControllable } from '../use-controllable';

export interface ToggleChipProps extends Omit<ComponentProps<'button'>, 'value' | 'children'> {
  label: string;
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
}

/** The look of a filter, for a button that opens one too: on, it has the ground of what is chosen. */
export const filterClass = (on: boolean) =>
  cn(
    buttonShape,
    'px-4',
    on
      ? `border-line-control hover:bg-chosen-hover ${chosen}`
      : 'border-border bg-transparent font-medium text-text-muted hover:bg-quiet-hover hover:text-text active:bg-quiet-pressed',
  );

export interface OpenChipProps extends Omit<ComponentProps<'button'>, 'type'> {
  /** It has a value: it then looks as what is chosen does. */
  on?: boolean;
  /** Its words. A long value is cut; the whole stands in the title. */
  words: string;
}

/** A filter that opens what it needs: the trigger of a Popover. */
export function OpenChip({ on = false, words, className, ...rest }: OpenChipProps) {
  return (
    <button
      {...rest}
      type="button"
      data-ui="button"
      title={words}
      className={cn(filterClass(on), 'shrink-0', className)}
    >
      <span data-whole className="max-w-(--width-cell) min-w-0 truncate">
        {words}
      </span>
      <ChevronDown aria-hidden className="size-4 shrink-0" />
    </button>
  );
}

/** A filter that is on or off: "Refused only". On, it has a tick and the ground of what is chosen. */
export function ToggleChip({
  label,
  pressed,
  defaultPressed = false,
  onPressedChange,
  className,
  ...rest
}: ToggleChipProps) {
  const [on, setOn] = useControllable(pressed, defaultPressed, onPressedChange);
  return (
    <button
      {...rest}
      type="button"
      data-ui="button"
      aria-pressed={on}
      onClick={() => setOn(!on)}
      className={cn(filterClass(on), className)}
    >
      {on && <Check aria-hidden className="size-4 shrink-0" />}
      <span className={wrap}>{label}</span>
    </button>
  );
}
