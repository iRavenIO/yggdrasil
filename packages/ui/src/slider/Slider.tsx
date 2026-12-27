import { Slider as Radix } from 'radix-ui';
import { useContext } from 'react';
import { focusRing, mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { FieldContext, useControl } from '../field/context';
import { useControllable } from '../use-controllable';

export interface SliderProps {
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** How a value is written, on the page and to a screen reader. */
  format?: (value: number) => string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
}

export function Slider({
  value,
  defaultValue,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  format = String,
  disabled = false,
  ...rest
}: SliderProps) {
  const [current, setCurrent] = useControllable(value, defaultValue ?? min, onValueChange);
  const field = useContext(FieldContext);
  const own = useControl(rest);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Radix.Root
        value={[current]}
        onValueChange={([next]) => setCurrent(next!)}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className="relative flex min-h-control w-full touch-none items-center select-none data-disabled:opacity-60"
      >
        <Radix.Track className="relative h-1 grow rounded-full bg-line-control">
          <Radix.Range className="absolute h-full rounded-full bg-primary-on-surface" />
        </Radix.Track>
        <Radix.Thumb
          {...own}
          aria-label={rest['aria-label']}
          aria-labelledby={rest['aria-label'] ? undefined : field?.labelId}
          aria-valuetext={format(current)}
          className={cn(
            'block size-5 rounded-full border-2 border-primary-on-surface bg-surface-raised',
            focusRing,
          )}
        />
      </Radix.Root>
      <div className={cn('flex justify-between gap-2', mutedText)}>
        <span className={wrap}>
          <bdi>{format(min)}</bdi>
        </span>
        <span className={cn('font-medium text-text', wrap)}>
          <bdi>{format(current)}</bdi>
        </span>
        <span className={wrap}>
          <bdi>{format(max)}</bdi>
        </span>
      </div>
    </div>
  );
}
