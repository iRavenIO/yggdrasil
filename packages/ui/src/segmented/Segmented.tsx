import { ToggleGroup } from 'radix-ui';
import { wrap } from '../classes';
import { tabClass, tabList } from '../tabs/Tabs';
import { useControllable } from '../use-controllable';

export interface SegmentedProps {
  /** The name of the choice for a screen reader. */
  label: string;
  options: { value: string; label: string; disabled?: boolean }[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
}

/** One of a few, all of them seen: a length of time, a way to look. For parts of a page take Tabs. */
export function Segmented({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  disabled = false,
}: SegmentedProps) {
  const [at, setAt] = useControllable(
    value,
    defaultValue ?? options[0]?.value ?? '',
    onValueChange,
  );
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={at}
      disabled={disabled}
      loop
      // A press on the chosen one would leave nothing chosen.
      onValueChange={(next) => next && setAt(next)}
      className={tabList}
    >
      {options.map((one) => (
        <ToggleGroup.Item
          key={one.value}
          value={one.value}
          disabled={one.disabled ?? false}
          className={tabClass(one.value === at)}
        >
          <span className={wrap}>{one.label}</span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
